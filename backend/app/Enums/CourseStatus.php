<?php

declare(strict_types=1);

namespace App\Enums;

enum CourseStatus: string
{
    case ACTIVE = 'active';
    case ARCHIVED = 'archived';

    /**
     * @return list<string>
     */
    public static function values(): array
    {
        return array_column(self::cases(), 'value');
    }
}
