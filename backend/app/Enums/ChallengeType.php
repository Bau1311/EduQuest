<?php

declare(strict_types=1);

namespace App\Enums;

enum ChallengeType: string
{
    case MULTIPLE_CHOICE = 'multiple_choice';
    case TEXT_ANSWER = 'text_answer';
    case CODE_CIPHER = 'code_cipher';
    case SEQUENCE_ORDER = 'sequence_order';
    case ITEM_INTERACTION = 'item_interaction';

    /**
     * @return list<string>
     */
    public static function values(): array
    {
        return array_column(self::cases(), 'value');
    }
}
