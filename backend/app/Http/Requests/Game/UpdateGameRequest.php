<?php

declare(strict_types=1);

namespace App\Http\Requests\Game;

use App\Enums\UserRole;
use Illuminate\Foundation\Http\FormRequest;

class UpdateGameRequest extends FormRequest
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
            'title' => ['sometimes', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:5000'],
            'course_id' => ['prohibited'],
            'status' => ['prohibited'],
            'version' => ['prohibited'],
            'published_at' => ['prohibited'],
        ];
    }
}
