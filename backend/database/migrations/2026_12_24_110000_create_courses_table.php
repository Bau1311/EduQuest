<?php

declare(strict_types=1);

use App\Enums\CourseStatus;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('courses', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('teacher_id')->constrained('users')->restrictOnDelete();
            $table->string('code', 32)->unique();
            $table->string('title', 255);
            $table->text('description')->nullable();
            $table->string('status', 32)->default(CourseStatus::ACTIVE->value);
            $table->timestamps();
            $table->softDeletes();

            $table->index(['teacher_id', 'status']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('courses');
    }
};
