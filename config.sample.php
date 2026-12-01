<?php
// Copy this file to config.php and fill in your database details.
// config.php is git-ignored and blocked from the web by .htaccess. Never commit real credentials.
return [
    'db' => [
        'host' => 'localhost',          // Hostinger: usually "localhost"
        'port' => 3306,
        'name' => 'u123456789_recipes', // hPanel → Databases → MySQL Databases
        'user' => 'u123456789_recipes',
        'pass' => 'change-me',
    ],

    // Shown in the header and page titles.
    'app_name' => 'Rasoi',

    // Leave null to auto-detect. Set e.g. '/recipes' if the app lives in a sub-folder and auto-detect fails.
    'base_path' => null,

    // Redirect every request to HTTPS (turn on once your SSL certificate is active).
    'force_https' => false,

    // Only trust X-Forwarded-Proto when you are behind a proxy/CDN you control (e.g. Cloudflare).
    'trust_proxy' => false,

    // Optional: your domain (e.g. 'recipes.example.in'). Used for the HTTPS redirect instead of the request's Host header.
    'canonical_host' => null,

    // Never enable on a live site: shows PHP errors to visitors.
    'debug' => false,
];
