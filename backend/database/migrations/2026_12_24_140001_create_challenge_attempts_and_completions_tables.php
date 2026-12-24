<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('challenge_attempts', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('game_session_id')->constrained('game_sessions')->restrictOnDelete();
            $table->foreignId('challenge_id')->constrained('challenges')->restrictOnDelete();
            $table->string('idempotency_key', 64)->nullable();
            $table->json('submitted_answer');
            $table->boolean('is_correct');
            $table->unsignedInteger('attempt_number')->default(1);
            $table->timestamps();

            $table->unique(['game_session_id', 'idempotency_key']);
            $table->index(['game_session_id', 'challenge_id']);
        });

        Schema::create('challenge_completions', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('game_session_id')->constrained('game_sessions')->restrictOnDelete();
            $table->foreignId('challenge_id')->constrained('challenges')->restrictOnDelete();
            $table->unsignedInteger('score_awarded')->default(0);
            $table->unsignedInteger('xp_awarded')->default(0);
            $table->timestamp('completed_at');
            $table->timestamps();

            $table->unique(['game_session_id', 'challenge_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('challenge_completions');
        Schema::dropIfExists('challenge_attempts');
    }
};
