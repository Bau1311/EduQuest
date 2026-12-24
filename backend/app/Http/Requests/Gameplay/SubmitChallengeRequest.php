<?php

declare(strict_types=1);

namespace App\Http\Requests\Gameplay;

use Illuminate\Foundation\Http\FormRequest;

class SubmitChallengeRequest extends FormRequest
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
            'answer' => ['required'],
            'idempotency_key' => ['nullable', 'string', 'max:64'],
            'score' => ['prohibited'],
            'xp' => ['prohibited'],
            'is_correct' => ['prohibited'],
            'is_completed' => ['prohibited'],
            'reward_id' => ['prohibited'],
        ];
    }
}
