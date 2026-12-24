<?php

declare(strict_types=1);

namespace App\Enums;

enum GameStatus: string
{
    case DRAFT = 'draft';
    case PUBLISHED = 'published';
    case ARCHIVED = 'archived';

    /**
     * @return list<string>
     */
    public static function values(): array
    {
        return array_column(self::cases(), 'value');
    }

    public function canTransitionTo(self $target): bool
    {
        return match ($this) {
            self::DRAFT => in_array($target, [self::PUBLISHED, self::ARCHIVED], true),
            self::PUBLISHED => $target === self::ARCHIVED,
            self::ARCHIVED => $target === self::DRAFT,
        };
    }
}
