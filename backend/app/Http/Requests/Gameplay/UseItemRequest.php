<?php

declare(strict_types=1);

namespace App\Http\Requests\Gameplay;

use Illuminate\Foundation\Http\FormRequest;

class UseItemRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'target_object_id' => ['nullable', 'integer', 'exists:game_objects,id'],
        ];
    }
}
