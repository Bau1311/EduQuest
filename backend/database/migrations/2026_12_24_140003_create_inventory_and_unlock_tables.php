<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('session_inventory_items', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('game_session_id')->constrained('game_sessions')->restrictOnDelete();
            $table->foreignId('game_object_id')->constrained('game_objects')->restrictOnDelete();
            $table->string('item_key', 64);
            $table->string('name', 255);
            $table->unsignedInteger('quantity')->default(1);
            $table->boolean('is_consumed')->default(false);
            $table->timestamp('acquired_at');
            $table->timestamps();

            $table->unique(['game_session_id', 'game_object_id']);
        });

        Schema::create('session_unlocks', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('game_session_id')->constrained('game_sessions')->restrictOnDelete();
            $table->string('unlock_type', 32);
            $table->unsignedBigInteger('target_id');
            $table->timestamp('unlocked_at');
            $table->timestamps();

            $table->unique(['game_session_id', 'unlock_type', 'target_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('session_unlocks');
        Schema::dropIfExists('session_inventory_items');
    }
};
