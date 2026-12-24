<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('game_objects', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('room_id')->constrained('rooms')->restrictOnDelete();
            $table->string('type', 32)->index();
            $table->string('name', 255);
            $table->integer('x')->default(0);
            $table->integer('y')->default(0);
            $table->unsignedInteger('sort_order')->default(1);
            $table->json('config')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['room_id', 'sort_order']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('game_objects');
    }
};
