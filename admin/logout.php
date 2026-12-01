<?php
declare(strict_types=1);
require __DIR__ . '/../includes/admin.php';

require_post_csrf();
logout_admin();
header('Location: ' . url('admin/login.php'), true, 303);
