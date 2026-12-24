<?php

declare(strict_types=1);

namespace App\Enums;

enum GameObjectType: string
{
    case DOOR = 'door';
    case CHEST = 'chest';
    case KEY = 'key';
    case NOTE = 'note';
    case BOOK = 'book';
    case SWITCH = 'switch';
    case NPC = 'npc';
    case TERMINAL = 'terminal';
    case PROP = 'prop';

    /**
     * @return list<string>
     */
    public static function values(): array
    {
        return array_column(self::cases(), 'value');
    }
}
