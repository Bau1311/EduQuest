<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Engines\ChallengeEngine;
use App\Engines\GameEngine;
use App\Engines\ScoringEngine;
use App\Enums\EnrollmentStatus;
use App\Enums\GameStatus;
use App\Enums\UserRole;
use App\Models\Challenge;
use App\Models\Course;
use App\Models\Enrollment;
use App\Models\Game;
use App\Models\GameSession;
use App\Models\Room;
use App\Models\ScoreTransaction;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use RuntimeException;
use Tests\TestCase;

class ConcurrencyAndLedgerConsistencyTest extends TestCase
{
    use RefreshDatabase;

    private function makePlayableSetup(): array
    {
        $teacher = User::factory()->create();
        $teacher->role = UserRole::TEACHER;
        $teacher->save();

        $student = User::factory()->create();
        $student->role = UserRole::STUDENT;
        $student->save();
        $token = $student->createToken('game-client', ['*'], now()->addMinutes(480))->plainTextToken;

        $course = new Course(['code' => 'CONC_'.uniqid(), 'title' => 'Concurrency']);
        $course->teacher_id = $teacher->id;
        $course->save();

        $enrollment = new Enrollment;
        $enrollment->course_id = $course->id;
        $enrollment->student_id = $student->id;
        $enrollment->status = EnrollmentStatus::ACTIVE;
        $enrollment->enrolled_at = now();
        $enrollment->save();

        $game = new Game(['title' => 'Concurrency Escape']);
        $game->course_id = $course->id;
        $game->status = GameStatus::PUBLISHED;
        $game->published_at = now();
        $game->save();

        $room = new Room(['name' => 'Room 1', 'sort_order' => 1]);
        $room->game_id = $game->id;
        $room->save();

        $challenge = new Challenge([
            'type' => 'text_answer',
            'title' => 'Q1',
            'public_config' => ['prompt' => 'Answer?'],
            'secret_config' => ['correct_answer' => 'yes'],
        ]);
        $challenge->room_id = $room->id;
        $challenge->save();

        return [$student, $token, $game, $challenge];
    }

    public function test_score_ledger_matches_session_totals_and_prevents_double_completion_bonus(): void
    {
        [, $token, $game, $challenge] = $this->makePlayableSetup();

        $sessionId = $this->withHeader('Authorization', 'Bearer '.$token)
            ->postJson('/api/v1/games/'.$game->id.'/sessions')
            ->json('data.id');

        // Wrong attempt + right attempt + second right attempt (different idempotency key)
        $this->withHeader('Authorization', 'Bearer '.$token)
            ->postJson('/api/v1/sessions/'.$sessionId.'/challenges/'.$challenge->id.'/submit', [
                'answer' => 'no',
                'idempotency_key' => 'k1',
            ])->assertStatus(200);

        $this->withHeader('Authorization', 'Bearer '.$token)
            ->postJson('/api/v1/sessions/'.$sessionId.'/challenges/'.$challenge->id.'/submit', [
                'answer' => 'yes',
                'idempotency_key' => 'k2',
            ])->assertStatus(200);

        $this->withHeader('Authorization', 'Bearer '.$token)
            ->postJson('/api/v1/sessions/'.$sessionId.'/challenges/'.$challenge->id.'/submit', [
                'answer' => 'yes',
                'idempotency_key' => 'k3',
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.score_awarded', 0);

        $this->withHeader('Authorization', 'Bearer '.$token)
            ->postJson('/api/v1/sessions/'.$sessionId.'/complete')
            ->assertStatus(200);

        /** @var GameSession $session */
        $session = GameSession::query()->findOrFail($sessionId);
        $ledgerScore = (int) ScoreTransaction::query()->where('game_session_id', $sessionId)->sum('score_delta');
        $ledgerXp = (int) ScoreTransaction::query()->where('game_session_id', $sessionId)->sum('xp_delta');

        $this->assertSame($ledgerScore, $session->total_score);
        $this->assertSame($ledgerXp, $session->total_xp);
        $this->assertSame(290, $session->total_score); // 90 (2nd attempt) + 200 completion
        $this->assertSame(150, $session->total_xp); // 50 + 100
    }

    public function test_transaction_rollback_leaves_no_partial_state_on_scoring_failure(): void
    {
        [$student, , $game, $challenge] = $this->makePlayableSetup();

        $session = new GameSession;
        $session->user_id = $student->id;
        $session->game_id = $game->id;
        $session->started_at = now();
        $session->expires_at = now()->addMinutes(60);
        $session->save();

        $failingScoring = new class extends ScoringEngine
        {
            public function awardForChallenge(GameSession $session, Challenge $challenge, $completion, int $attemptNumber): array
            {
                throw new RuntimeException('Simulated ledger failure');
            }
        };

        $engine = new ChallengeEngine(app(GameEngine::class), $failingScoring);

        try {
            $engine->submit($session, $challenge, 'yes', 'rollback-key');
            $this->fail('Expected RuntimeException');
        } catch (RuntimeException) {
            // Expected
        }

        $this->assertDatabaseCount('challenge_attempts', 0);
        $this->assertDatabaseCount('challenge_completions', 0);
        $this->assertDatabaseCount('score_transactions', 0);
    }

    public function test_gameplay_rate_limiter_triggers_429_after_60_requests(): void
    {
        [, $token, $game, $challenge] = $this->makePlayableSetup();

        $sessionId = $this->withHeader('Authorization', 'Bearer '.$token)
            ->postJson('/api/v1/games/'.$game->id.'/sessions')
            ->json('data.id');

        for ($i = 1; $i <= 60; $i++) {
            $this->withHeader('Authorization', 'Bearer '.$token)
                ->postJson('/api/v1/sessions/'.$sessionId.'/challenges/'.$challenge->id.'/submit', [
                    'answer' => 'no',
                    'idempotency_key' => 'rl-'.$i,
                ])
                ->assertStatus(200);
        }

        $this->withHeader('Authorization', 'Bearer '.$token)
            ->postJson('/api/v1/sessions/'.$sessionId.'/challenges/'.$challenge->id.'/submit', [
                'answer' => 'no',
                'idempotency_key' => 'rl-61',
            ])
            ->assertStatus(429);
    }
}
