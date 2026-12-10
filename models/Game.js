//the schema describes what info each saved game should contain

const mongoose = require("mongoose");

const gameSchema = new mongoose.Schema({
    player: {
        name: {
            type: String,
            required: true,
            trim: true
        },

        collection: {
            type: String,
            required: true,
            enum: ["matcha"]
        }
    },

    energy: {
        type: Number,
        required: true,
        min: 0,
        default: 100
    },

    money: {
        type: Number,
        required: true,
        min: 0,
        default: 0
    },

    cell_contents: {
        type: [[mongoose.Schema.Types.Mixed]],
        required: true
    },

    collections: {
        matcha: {
            type: [Number],
            default: []
        }
    }
}, { timestamps: true });

const Game = mongoose.model("Game", gameSchema);

module.exports = Game;