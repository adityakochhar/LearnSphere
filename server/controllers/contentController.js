// server/controllers/contentController.js

import Subject from '../models/Subject.js';
import redis from '../config/redis.js';

const CACHE_EXPIRATION = 3600; // 1 hour for cache expiration

// Best-effort cache write. Caching is an optimisation, so a Redis failure must
// never turn a successful database read into a 500 for the user.
const cacheSet = async (key, value) => {
    if (!redis || redis.status !== 'ready') return;
    try {
        await redis.set(key, JSON.stringify(value), 'EX', CACHE_EXPIRATION);
    } catch (error) {
        console.warn(`[Cache] Write skipped for ${key}: ${error.message}`);
    }
};

// @desc    Get all subjects (for homepage/year/branch view)
// @route   GET /api/content/subjects
// @access  Public
export const getAllSubjects = async (req, res) => {
    try {
        const subjects = await Subject.find().select('name year branch completionPercentage');

        // Cache key is always 'all_subjects_cache'
        await cacheSet('all_subjects_cache', subjects);

        res.status(200).json(subjects);

    } catch (error) {
        res.status(500).json({ message: 'Server error fetching subjects', error: error.message });
    }
};

// @desc    Get subject details and all related content (Syllabus, Notes, Videos)
// @route   GET /api/content/subject/:id
// @access  Public
export const getSubjectContent = async (req, res) => {
    const { id } = req.params;

    try {
        // Populate the content array to get the full link details
        const subject = await Subject.findById(id).populate('content');

        if (!subject) {
            return res.status(404).json({ message: 'Subject not found.' });
        }

        // Cache was missed (req.cacheKey is present), so store the result
        if (req.cacheKey) {
            await cacheSet(req.cacheKey, subject);
        }

        res.status(200).json(subject);

    } catch (error) {
        res.status(500).json({ message: 'Server error fetching subject content', error: error.message });
    }
};
