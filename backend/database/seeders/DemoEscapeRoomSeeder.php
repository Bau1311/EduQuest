<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Enums\ChallengeStatus;
use App\Enums\CourseStatus;
use App\Enums\EnrollmentStatus;
use App\Enums\GameStatus;
use App\Enums\UserRole;
use App\Enums\UserStatus;
use App\Models\Challenge;
use App\Models\Course;
use App\Models\Enrollment;
use App\Models\Game;
use App\Models\GameObject;
use App\Models\Room;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class DemoEscapeRoomSeeder extends Seeder
{
    public function run(): void
    {
        DB::transaction(function (): void {
            $teacher = User::query()->where('email', 'demo.teacher@eduquest.test')->first();
            if ($teacher === null) {
                $teacher = new User([
                    'name' => 'Demo Teacher',
                    'email' => 'demo.teacher@eduquest.test',
                    'password' => (string) env('DEMO_TEACHER_PASSWORD', 'DemoTeacher123!'),
                ]);
                $teacher->role = UserRole::TEACHER;
                $teacher->status = UserStatus::ACTIVE;
                $teacher->save();
            }

            $student = User::query()->where('email', 'demo.student@eduquest.test')->first();
            if ($student === null) {
                $student = new User([
                    'name' => 'Demo Student',
                    'email' => 'demo.student@eduquest.test',
                    'password' => (string) env('DEMO_STUDENT_PASSWORD', 'DemoStudent123!'),
                ]);
                $student->role = UserRole::STUDENT;
                $student->status = UserStatus::ACTIVE;
                $student->save();
            }

            $course = Course::query()->where('code', 'DEMO-101')->first();
            if ($course === null) {
                $course = new Course([
                    'code' => 'DEMO-101',
                    'title' => 'Foundations of Computer Science',
                    'description' => 'Interactive escape-room demonstration course.',
                ]);
                $course->teacher_id = $teacher->id;
                $course->status = CourseStatus::ACTIVE;
                $course->save();
            }

            Enrollment::query()->firstOrCreate(
                ['course_id' => $course->id, 'student_id' => $student->id],
                ['status' => EnrollmentStatus::ACTIVE, 'enrolled_at' => now()],
            );

            $game = Game::query()
                ->where('course_id', $course->id)
                ->where('title', 'The Algorithm Vault')
                ->first();

            if ($game === null) {
                $game = new Game([
                    'title' => 'The Algorithm Vault',
                    'description' => 'Solve all five challenges across two rooms to unlock the vault.',
                ]);
                $game->course_id = $course->id;
                $game->status = GameStatus::PUBLISHED;
                $game->version = 1;
                $game->published_at = now();
                $game->save();
            }

            $room1 = Room::query()->firstOrCreate(
                ['game_id' => $game->id, 'name' => 'Entry Atrium'],
                [
                    'description' => 'Inspect clues and collect the Silver Key.',
                    'sort_order' => 1,
                    'layout' => ['width' => 960, 'height' => 540, 'spawn_x' => 120, 'spawn_y' => 270],
                ],
            );

            $room2 = Room::query()->firstOrCreate(
                ['game_id' => $game->id, 'name' => 'Core Vault'],
                [
                    'description' => 'Complete the final sequence and key lock.',
                    'sort_order' => 2,
                    'layout' => [
                        'width' => 960,
                        'height' => 540,
                        'spawn_x' => 120,
                        'spawn_y' => 270,
                        'requires_previous_room' => true,
                    ],
                ],
            );

            $noteObj = GameObject::query()->firstOrCreate(
                ['room_id' => $room1->id, 'name' => 'Welcome Note'],
                ['type' => 'note', 'x' => 240, 'y' => 180, 'sort_order' => 1, 'config' => ['text' => 'Binary 1010 equals decimal 10.']],
            );

            $keyObj = GameObject::query()->firstOrCreate(
                ['room_id' => $room1->id, 'name' => 'Silver Key'],
                ['type' => 'key', 'x' => 420, 'y' => 180, 'sort_order' => 2, 'config' => ['collectible' => true]],
            );

            $term1 = GameObject::query()->firstOrCreate(
                ['room_id' => $room1->id, 'name' => 'Terminal Alpha'],
                ['type' => 'terminal', 'x' => 620, 'y' => 270, 'sort_order' => 3],
            );

            $term2 = GameObject::query()->firstOrCreate(
                ['room_id' => $room2->id, 'name' => 'Vault Console'],
                ['type' => 'terminal', 'x' => 520, 'y' => 270, 'sort_order' => 1],
            );

            $doorObj = GameObject::query()->firstOrCreate(
                ['room_id' => $room2->id, 'name' => 'Exit Door'],
                ['type' => 'door', 'x' => 760, 'y' => 270, 'sort_order' => 2],
            );

            $this->seedChallenge($room1->id, $term1->id, 1, 'multiple_choice', 'Binary Check', [
                'prompt' => 'What is 1010 in decimal?',
                'options' => ['8', '10', '12'],
            ], ['correct_answer' => '10']);

            $this->seedChallenge($room1->id, $noteObj->id, 2, 'text_answer', 'Logic Gate', [
                'prompt' => 'Which gate outputs true only when both inputs are true?',
            ], ['correct_answer' => 'AND']);

            $this->seedChallenge($room1->id, null, 3, 'code_cipher', 'Vault Passcode', [
                'prompt' => 'Enter the uppercase passcode:',
                'cipher_text' => 'EDU-101',
            ], ['correct_answer' => 'EDU-101']);

            $this->seedChallenge($room2->id, $term2->id, 1, 'sequence_order', 'Boot Sequence', [
                'prompt' => 'Order the boot steps:',
                'items' => ['Kernel', 'BIOS', 'Shell'],
            ], ['correct_sequence' => ['BIOS', 'Kernel', 'Shell']]);

            $this->seedChallenge($room2->id, $doorObj->id, 2, 'item_interaction', 'Unlock Exit', [
                'prompt' => 'Use the Silver Key collected in Room 1.',
            ], ['required_game_object_id' => $keyObj->id]);
        });
    }

    /**
     * @param  array<string, mixed>  $publicConfig
     * @param  array<string, mixed>  $secretConfig
     */
    private function seedChallenge(
        int $roomId,
        ?int $objectId,
        int $sortOrder,
        string $type,
        string $title,
        array $publicConfig,
        array $secretConfig,
    ): void {
        $exists = Challenge::query()
            ->where('room_id', $roomId)
            ->where('title', $title)
            ->exists();

        if ($exists) {
            return;
        }

        $challenge = new Challenge([
            'game_object_id' => $objectId,
            'type' => $type,
            'title' => $title,
            'public_config' => $publicConfig,
            'secret_config' => $secretConfig,
            'sort_order' => $sortOrder,
            'status' => ChallengeStatus::ACTIVE->value,
        ]);
        $challenge->room_id = $roomId;
        $challenge->save();
    }
}
