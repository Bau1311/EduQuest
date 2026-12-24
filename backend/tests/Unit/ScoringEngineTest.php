<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Engines\ScoringEngine;
use App\Models\Challenge;
use App\Models\ChallengeCompletion;
use App\Models\Course;
use App\Models\Game;
use App\Models\GameSession;
use App\Models\Room;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ScoringEngineTest extends TestCase
{
    use RefreshDatabase;

    public function test_calculates_score_with_penalty_and_floor(): void
    {
        $engine = new ScoringEngine;

        $this->assertSame(['score' => 100, 'xp' => 50], $engine->calculateChallengeReward(1));
        $this->assertSame(['score' => 90, 'xp' => 50], $engine->calculateChallengeReward(2));
        $this->assertSame(['score' => 20, 'xp' => 50], $engine->calculateChallengeReward(20));
    }

    public function test_awards_once_per_challenge_and_prevents_duplicate_grants(): void
    {
        $teacher = User::factory()->create();
        $student = User::factory()->create();

        $course = new Course(['code' => 'SC101', 'title' => 'Scoring']);
        $course->teacher_id = $teacher->id;
        $course->save();

        $game = new Game(['title' => 'Game']);
        $game->course_id = $course->id;
        $game->save();

        $room = new Room(['name' => 'R1']);
        $room->game_id = $game->id;
        $room->save();

        $challenge = new Challenge([
            'type' => 'text_answer',
            'title' => 'Q1',
            'public_config' => ['prompt' => 'Hi'],
            'secret_config' => ['correct_answer' => 'hi'],
        ]);
        $challenge->room_id = $room->id;
        $challenge->save();

        $session = new GameSession;
        $session->user_id = $student->id;
        $session->game_id = $game->id;
        $session->started_at = now();
        $session->expires_at = now()->addMinutes(60);
        $session->save();

        $completion = new ChallengeCompletion;
        $completion->game_session_id = $session->id;
        $completion->challenge_id = $challenge->id;
        $completion->completed_at = now();
        $completion->save();

        $engine = new ScoringEngine;
        $first = $engine->awardForChallenge($session, $challenge, $completion, 2);
        $second = $engine->awardForChallenge($session, $challenge, $completion, 2);

        $this->assertSame(['score_awarded' => 90, 'xp_awarded' => 50], $first);
        $this->assertSame(['score_awarded' => 0, 'xp_awarded' => 0], $second);
        $this->assertDatabaseCount('score_transactions', 1);

        $engine->awardForGameCompletion($session);
        $engine->awardForGameCompletion($session);

        $session->refresh();
        $this->assertSame(290, $session->total_score);
        $this->assertSame(150, $session->total_xp);
        $this->assertDatabaseCount('reward_grants', 1);
    }
}
