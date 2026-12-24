<?php

declare(strict_types=1);

namespace App\Http\Requests\Course;

use App\Enums\UserRole;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreCourseRequest extends FormRequest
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
        $isAdmin = $this->user()?->hasRole(UserRole::ADMIN) ?? false;

        return [
            'code' => ['required', 'string', 'max:32', 'alpha_dash', 'unique:courses,code'],
            'title' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:5000'],
            'teacher_id' => $isAdmin
                ? ['sometimes', 'integer', Rule::exists('users', 'id')->where('role', UserRole::TEACHER->value)]
                : ['prohibited'],
            'status' => ['prohibited'],
        ];
    }
}
