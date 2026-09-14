/**
 * LearnSphere demo seeder
 * ------------------------------------------------------------------
 * Creates an admin account plus a full CS branch (4 years, 16 subjects,
 * 48 content items) so the live site has something to show.
 *
 * Safe to run more than once — everything is upserted, nothing is deleted.
 *
 * Credentials are NEVER stored in this file. They are read from .env,
 * which is gitignored, so this script is safe to commit:
 *
 *   ADMIN_EMAIL=you@yourmail.com
 *   ADMIN_PASSWORD=some-strong-password
 *   ADMIN_USERNAME=admin          # optional, defaults to "admin"
 *
 * Then:  node seed.js
 *
 * After it finishes it clears the Redis content caches, otherwise the
 * site can keep serving the old empty response for up to 30 minutes.
 */

import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

import User from "./models/User.js";
import Branch from "./models/Branch.js";
import Subject from "./models/Subject.js";
import Content from "./models/Content.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, "..", ".env") });
dotenv.config({ path: path.join(__dirname, ".env") });

// Read from the environment only. No fallback, no hardcoded credential —
// if the variables are missing the script refuses to run.
const ADMIN_EMAIL = process.env.ADMIN_EMAIL;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
const ADMIN_USERNAME = process.env.ADMIN_USERNAME || "admin";

const YEARS = ["First Year", "Second Year", "Third Year", "Fourth Year"];

// Links are placeholders pointing at real, stable topic hubs.
// Replace them with your own material once you are happy with the layout.
const HUB = {
  ds: "https://www.geeksforgeeks.org/data-structures/",
  os: "https://www.geeksforgeeks.org/operating-systems/",
  cn: "https://www.geeksforgeeks.org/computer-network-tutorials/",
  dbms: "https://www.geeksforgeeks.org/dbms/",
  java: "https://www.geeksforgeeks.org/java/",
  c: "https://www.geeksforgeeks.org/c-programming-language/",
  ml: "https://www.geeksforgeeks.org/machine-learning/",
  se: "https://www.geeksforgeeks.org/software-engineering/",
  gfg: "https://www.geeksforgeeks.org/",
  nptel: "https://nptel.ac.in/",
  yt: "https://www.youtube.com/@freecodecamp",
};

const CURRICULUM = {
  "First Year": [
    ["Programming for Problem Solving", HUB.c, 100],
    ["Engineering Mathematics I", HUB.gfg, 100],
    ["Digital Electronics", HUB.gfg, 100],
    ["Communication Skills", HUB.gfg, 100],
  ],
  "Second Year": [
    ["Data Structures and Algorithms", HUB.ds, 85],
    ["Object Oriented Programming with Java", HUB.java, 80],
    ["Database Management Systems", HUB.dbms, 75],
    ["Computer Organisation and Architecture", HUB.gfg, 70],
  ],
  "Third Year": [
    ["Operating Systems", HUB.os, 60],
    ["Computer Networks", HUB.cn, 55],
    ["Software Engineering", HUB.se, 45],
    ["Design and Analysis of Algorithms", HUB.ds, 40],
  ],
  "Fourth Year": [
    ["Machine Learning", HUB.ml, 25],
    ["Cloud Computing", HUB.gfg, 20],
    ["Cryptography and Network Security", HUB.gfg, 15],
    ["Major Project", HUB.gfg, 10],
  ],
};

function contentFor(subjectName, hub) {
  return [
    { title: `${subjectName} — Syllabus and Unit Breakdown`, category: "syllabus", link: HUB.nptel },
    { title: `${subjectName} — Complete Notes`, category: "notes", link: hub },
    { title: `${subjectName} — Video Lecture Series`, category: "reference_video", link: HUB.yt },
  ];
}

async function run() {
  const uri = process.env.MONGO_URI;
  if (!uri) {
    console.error("MONGO_URI missing. Check your .env file.");
    process.exit(1);
  }

  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) {
    console.error(
      "\nADMIN_EMAIL and ADMIN_PASSWORD must be set in .env before seeding.\n" +
        "Add them to LearnSphere/.env (that file is gitignored):\n\n" +
        "  ADMIN_EMAIL=you@yourmail.com\n" +
        "  ADMIN_PASSWORD=your-strong-password\n"
    );
    process.exit(1);
  }

  if (ADMIN_PASSWORD.length < 10) {
    console.error("\nADMIN_PASSWORD is too short — use at least 10 characters.\n");
    process.exit(1);
  }

  await mongoose.connect(uri);
  console.log("connected to MongoDB\n");

  // ---- 1. admin account -------------------------------------------------
  let admin = await User.findOne({ email: ADMIN_EMAIL });
  if (admin) {
    if (admin.role !== "admin") {
      admin.role = "admin";
      await admin.save();
      console.log(`promoted existing user ${ADMIN_EMAIL} to admin`);
    } else {
      console.log(`admin already exists: ${ADMIN_EMAIL}`);
    }
  } else {
    const hashed = await bcrypt.hash(ADMIN_PASSWORD, await bcrypt.genSalt(10));
    admin = await User.create({
      username: ADMIN_USERNAME,
      email: ADMIN_EMAIL,
      password: hashed,
      role: "admin",
    });
    console.log(`created admin: ${ADMIN_EMAIL} (password taken from .env)`);
  }

  // ---- 2. branch --------------------------------------------------------
  const branch = await Branch.findOneAndUpdate(
    { name: "Computer Science Engineering" },
    { name: "Computer Science Engineering", years: YEARS },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  console.log(`branch ready: ${branch.name} (${branch.years.length} years)\n`);

  // ---- 3. subjects + content -------------------------------------------
  let subjectCount = 0;
  let contentCount = 0;

  for (const year of YEARS) {
    for (const [name, hub, progress] of CURRICULUM[year]) {
      const subject = await Subject.findOneAndUpdate(
        { branch: branch._id, year, name },
        {
          name,
          branch: branch._id,
          year,
          completionPercentage: progress,
          createdBy: admin._id,
        },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      );
      subjectCount++;

      for (const item of contentFor(name, hub)) {
        const existing = await Content.findOne({
          subject: subject._id,
          title: item.title,
        });
        if (existing) continue;

        const content = await Content.create({
          ...item,
          subject: subject._id,
          addedBy: admin._id,
        });
        await Subject.findByIdAndUpdate(subject._id, {
          $addToSet: { content: content._id },
        });
        contentCount++;
      }
      console.log(`  ${year.padEnd(12)} ${name}`);
    }
  }

  console.log(`\nsubjects ensured: ${subjectCount}`);
  console.log(`content items created this run: ${contentCount}`);

  // ---- 4. clear stale caches -------------------------------------------
  if (process.env.REDIS_URL) {
    const { default: Redis } = await import("ioredis");
    const redis = new Redis(process.env.REDIS_URL, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      // One-shot script: if Redis is unreachable, give up immediately rather
      // than retrying forever and keeping the process alive.
      retryStrategy: () => null,
    });
    redis.on("error", () => {}); // reported once below, not on every attempt
    try {
      await redis.connect();
      await redis.del("all_subjects_cache", "branches_cache");
      const keys = await redis.keys("subject_*");
      if (keys.length) await redis.del(...keys);
      console.log("redis content caches cleared");
    } catch (err) {
      console.warn(`redis skipped (${err.message}) — data is seeded either way`);
    } finally {
      redis.disconnect();
    }
  }

  await mongoose.disconnect();
  console.log("\ndone — reload the site and the branch should appear.");
  process.exit(0);
}

run().catch(async (err) => {
  console.error("\nseed failed:", err.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
