<?php

declare(strict_types=1);

use App\Enums\ChallengeStatus;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('challenges', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('room_id')->constrained('rooms')->restrictOnDelete();
            $table->foreignId('game_object_id')->nullable()->constrained('game_objects')->nullOnDelete();
            $table->string('type', 32)->index();
            $table->string('title', 255);
            $table->text('description')->nullable();
            $table->json('public_config');
            $table->json('secret_config');
            $table->unsignedInteger('sort_order')->default(1);
            $table->string('status', 32)->default(ChallengeStatus::ACTIVE->value);
            $table->timestamps();
            $table->softDeletes();

            $table->index(['room_id', 'sort_order']);
            $table->index(['type', 'status']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('challenges');
    }
};
