<?php

declare(strict_types=1);

namespace App\Http\Requests\Challenge;

use App\Enums\ChallengeStatus;
use App\Enums\ChallengeType;
use App\Enums\UserRole;
use App\Models\Room;
use App\Rules\SafeJsonConfig;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateChallengeRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->hasAnyRole([UserRole::TEACHER, UserRole::ADMIN]) ?? false;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        /** @var Room|null $room */
        $room = $this->route('room');

        return [
            'game_object_id' => [
                'nullable',
                'integer',
                Rule::exists('game_objects', 'id')->where('room_id', $room?->id),
            ],
            'type' => ['sometimes', 'string', Rule::in(ChallengeType::values())],
            'title' => ['sometimes', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:5000'],
            'public_config' => ['sometimes', 'array', new SafeJsonConfig],
            'secret_config' => ['sometimes', 'array', new SafeJsonConfig],
            'sort_order' => ['sometimes', 'integer', 'min:1', 'max:10000'],
            'status' => ['sometimes', 'string', Rule::in(ChallengeStatus::values())],
            'room_id' => ['prohibited'],
        ];
    }
}
