<?php
// robots.txt (served at /robots.txt by .htaccess) with an absolute sitemap link.
declare(strict_types=1);
require __DIR__ . '/includes/bootstrap.php';

header('Content-Type: text/plain; charset=utf-8');
header('Cache-Control: public, max-age=86400');
echo "User-agent: *\nDisallow: " . base_path() . "/admin/\nDisallow: " . base_path() . "/review.php\nDisallow: " . base_path() . "/api.php\n";
echo 'Sitemap: ' . absolute_url(url('sitemap.xml')) . "\n";
