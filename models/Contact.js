const mongoose = require("mongoose");

const contactSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        trim: true,
        minlength: 2,
        maxlength: 100
    },
    email: {
        type: String,
        required: true,
        trim: true,
        lowercase: true,
        maxlength: 254,
        match: /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
    },
    message: {
        type: String,
        required: true,
        trim: true,
        minlength: 10,
        maxlength: 5000
    }
}, {
    timestamps: true
});

module.exports = mongoose.model("Contact", contactSchema);
