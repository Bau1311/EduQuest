<?php

declare(strict_types=1);

namespace App\Http\Requests\Course;

use App\Enums\UserRole;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreEnrollmentRequest extends FormRequest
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
            'student_id' => [
                'required_without:student_email',
                'integer',
                Rule::exists('users', 'id')->where('role', UserRole::STUDENT->value),
            ],
            'student_email' => [
                'required_without:student_id',
                'email',
                Rule::exists('users', 'email')->where('role', UserRole::STUDENT->value),
            ],
        ];
    }
}
