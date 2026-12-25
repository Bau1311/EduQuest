<?php

declare(strict_types=1);

namespace App\Engines;

use App\Enums\GameSessionStatus;
use App\Models\Game;
use App\Models\GameSession;
use App\Models\User;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;

class GameEngine
{
    public const DEFAULT_SESSION_LIFETIME_MINUTES = 120;

    public function startOrResume(User $user, Game $game): GameSession
    {
        return DB::transaction(function () use ($user, $game): GameSession {
            /** @var GameSession|null $existing */
            $existing = GameSession::query()
                ->where('user_id', $user->id)
                ->where('game_id', $game->id)
                ->where('status', GameSessionStatus::ACTIVE->value)
                ->lockForUpdate()
                ->first();

            if ($existing !== null) {
                if ($existing->expires_at->isPast()) {
                    $existing->status = GameSessionStatus::EXPIRED;
                    $existing->save();
                } else {
                    return $existing->load(['completions', 'inventoryItems', 'unlocks', 'rewardGrants']);
                }
            }

            $firstRoomId = $game->rooms()->orderBy('sort_order')->value('id');

            $session = new GameSession;
            $session->user_id = $user->id;
            $session->game_id = $game->id;
            $session->current_room_id = $firstRoomId;
            $session->status = GameSessionStatus::ACTIVE;
            $session->total_score = 0;
            $session->total_xp = 0;
            $session->started_at = now();
            $session->expires_at = now()->addMinutes(self::DEFAULT_SESSION_LIFETIME_MINUTES);

            try {
                $session->save();
            } catch (UniqueConstraintViolationException) {
                /** @var GameSession $concurrentSession */
                $concurrentSession = GameSession::query()
                    ->where('user_id', $user->id)
                    ->where('game_id', $game->id)
                    ->where('status', GameSessionStatus::ACTIVE->value)
                    ->firstOrFail();

                return $concurrentSession->load(['completions', 'inventoryItems', 'unlocks', 'rewardGrants']);
            }

            return $session->load(['completions', 'inventoryItems', 'unlocks', 'rewardGrants']);
        });
    }

    public function refreshExpiration(GameSession $session): GameSession
    {
        if ($session->status === GameSessionStatus::ACTIVE && $session->expires_at->isPast()) {
            $session->status = GameSessionStatus::EXPIRED;
            $session->save();
        }

        return $session;
    }

    public function abandon(GameSession $session): GameSession
    {
        return DB::transaction(function () use ($session): GameSession {
            /** @var GameSession $locked */
            $locked = GameSession::query()->whereKey($session->id)->lockForUpdate()->firstOrFail();
            $this->refreshExpiration($locked);

            if ($locked->status === GameSessionStatus::ACTIVE) {
                $locked->status = GameSessionStatus::ABANDONED;
                $locked->save();
            }

            return $locked->load(['completions', 'inventoryItems', 'unlocks', 'rewardGrants']);
        });
    }
}
