<?php

declare(strict_types=1);

namespace App\Http\Requests\GameObject;

use App\Enums\GameObjectType;
use App\Enums\UserRole;
use App\Rules\SafeJsonConfig;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateGameObjectRequest extends FormRequest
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
            'type' => ['sometimes', 'string', Rule::in(GameObjectType::values())],
            'name' => ['sometimes', 'string', 'max:255'],
            'x' => ['sometimes', 'integer', 'min:-10000', 'max:100000'],
            'y' => ['sometimes', 'integer', 'min:-10000', 'max:100000'],
            'sort_order' => ['sometimes', 'integer', 'min:1', 'max:10000'],
            'config' => ['nullable', 'array', new SafeJsonConfig],
            'room_id' => ['prohibited'],
        ];
    }
}
