<?php

declare(strict_types=1);

namespace App\Http\Requests\Room;

use App\Enums\UserRole;
use App\Rules\SafeJsonConfig;
use Illuminate\Foundation\Http\FormRequest;

class UpdateRoomRequest extends FormRequest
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
        return [
            'name' => ['sometimes', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:5000'],
            'sort_order' => ['sometimes', 'integer', 'min:1', 'max:10000'],
            'layout' => ['nullable', 'array', new SafeJsonConfig],
            'game_id' => ['prohibited'],
        ];
    }
}
