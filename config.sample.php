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

    // Clean recipe URLs (/recipe/paneer-butter-masala). Needs mod_rewrite (on by default at Hostinger).
    // Set to false if links 404 on your host; the app then uses recipe.php?r=… URLs.
    'pretty_urls' => true,

    // Secret used to sign review forms and hash visitor IPs. Paste 64 random hex characters, e.g. from:
    //   php -r "echo bin2hex(random_bytes(32));"
    // If left null, a key derived from the database credentials is used.
    'app_secret' => null,

    // Never enable on a live site: shows PHP errors to visitors.
    'debug' => false,
];
