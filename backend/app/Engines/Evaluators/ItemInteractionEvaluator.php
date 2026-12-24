<?php

declare(strict_types=1);

namespace App\Engines\Evaluators;

use App\Models\Challenge;
use App\Models\GameSession;

class ItemInteractionEvaluator implements ChallengeEvaluatorInterface
{
    public function evaluate(GameSession $session, Challenge $challenge, mixed $submittedAnswer): bool
    {
        $requiredObjectId = $challenge->secret_config['required_game_object_id'] ?? null;
        $requiredItemKey = $challenge->secret_config['required_item_key'] ?? null;

        $query = $session->inventoryItems()->where('is_consumed', false);

        if (is_numeric($requiredObjectId)) {
            return $query->where('game_object_id', (int) $requiredObjectId)->exists();
        }

        if (is_string($requiredItemKey) && $requiredItemKey !== '') {
            return $query->where('item_key', $requiredItemKey)->exists();
        }

        // If no specific item requirement is configured, verify the submitted item ID belongs to this session.
        if (is_string($submittedAnswer) && str_starts_with($submittedAnswer, 'obj-')) {
            $objId = (int) substr($submittedAnswer, 4);

            return $objId > 0 && $query->where('game_object_id', $objId)->exists();
        }

        return false;
    }
}
