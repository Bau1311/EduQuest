<?php

declare(strict_types=1);

namespace App\Engines;

use App\Enums\ChallengeStatus;
use App\Models\ChallengeCompletion;
use App\Models\GameObject;
use App\Models\GameSession;
use App\Models\Room;
use App\Models\SessionInventoryItem;
use App\Models\SessionUnlock;

class RuleEngine
{
    /**
     * @return array{allowed: bool, reason: string|null}
     */
    public function evaluateObjectUnlock(GameSession $session, GameObject $object): array
    {
        $requires = $object->config['unlock_requires'] ?? null;
        if (! is_array($requires)) {
            return ['allowed' => true, 'reason' => null];
        }

        $requiredChallengeId = $requires['required_challenge_id'] ?? null;
        if (is_numeric($requiredChallengeId)) {
            $solved = ChallengeCompletion::query()
                ->where('game_session_id', $session->id)
                ->where('challenge_id', (int) $requiredChallengeId)
                ->exists();

            if (! $solved) {
                return ['allowed' => false, 'reason' => 'Required challenge has not been completed.'];
            }
        }

        $requiredObjectId = $requires['required_item_object_id'] ?? null;
        if (is_numeric($requiredObjectId)) {
            $hasItem = SessionInventoryItem::query()
                ->where('game_session_id', $session->id)
                ->where('game_object_id', (int) $requiredObjectId)
                ->where('is_consumed', false)
                ->exists();

            if (! $hasItem) {
                return ['allowed' => false, 'reason' => 'Required inventory item is missing.'];
            }
        }

        return ['allowed' => true, 'reason' => null];
    }

    /**
     * @return array{allowed: bool, reason: string|null}
     */
    public function canEnterRoom(GameSession $session, Room $targetRoom): array
    {
        $requiresPrev = (bool) ($targetRoom->layout['requires_previous_room'] ?? false);
        if (! $requiresPrev) {
            return ['allowed' => true, 'reason' => null];
        }

        $alreadyUnlocked = SessionUnlock::query()
            ->where('game_session_id', $session->id)
            ->where('unlock_type', 'room')
            ->where('target_id', $targetRoom->id)
            ->exists();

        if ($alreadyUnlocked) {
            return ['allowed' => true, 'reason' => null];
        }

        /** @var Room|null $previousRoom */
        $previousRoom = Room::query()
            ->where('game_id', $session->game_id)
            ->where('sort_order', '<', $targetRoom->sort_order)
            ->orderByDesc('sort_order')
            ->first();

        if ($previousRoom === null) {
            return ['allowed' => true, 'reason' => null];
        }

        $requiredChallengeIds = $previousRoom->challenges()
            ->where('status', ChallengeStatus::ACTIVE->value)
            ->pluck('id');

        if ($requiredChallengeIds->isEmpty()) {
            return ['allowed' => true, 'reason' => null];
        }

        $completedCount = ChallengeCompletion::query()
            ->where('game_session_id', $session->id)
            ->whereIn('challenge_id', $requiredChallengeIds)
            ->count();

        if ($completedCount < $requiredChallengeIds->count()) {
            return ['allowed' => false, 'reason' => 'Complete all challenges in the previous room first.'];
        }

        return ['allowed' => true, 'reason' => null];
    }
}
