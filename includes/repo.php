<?php
// Data access. Every query uses bound parameters; whitelisted values only for ORDER BY etc.
declare(strict_types=1);

/** Normalise GET filters to known values only. */
function read_filters(array $src): array
{
    $f = [
        'q'        => trim(mb_substr((string)($src['q'] ?? ''), 0, 80)),
        'region'   => in_array($src['region'] ?? '', REGIONS, true) ? $src['region'] : '',
        'diet'     => array_key_exists($src['diet'] ?? '', DIETS) ? $src['diet'] : '',
        'category' => array_key_exists($src['category'] ?? '', CATEGORIES) ? $src['category'] : '',
        'time'     => array_key_exists($src['time'] ?? '', TIME_BUCKETS) ? (string)$src['time'] : '',
        'saved'    => ($src['saved'] ?? '') === '1' ? '1' : '',
    ];
    return $f;
}

function find_recipes(PDO $pdo, array $f): array
{
    $where = [];
    $args = [];
    if ($f['q'] !== '') {
        // Search title, description and ingredient names.
        $where[] = '(r.title LIKE :q1 OR r.description LIKE :q2 OR EXISTS (SELECT 1 FROM ingredients i WHERE i.recipe_id = r.id AND i.name LIKE :q3))';
        $like = '%' . addcslashes($f['q'], '\\%_') . '%';
        $args[':q1'] = $like;
        $args[':q2'] = $like;
        $args[':q3'] = $like;
    }
    if ($f['region'] !== '') {
        $where[] = 'r.region = :region';
        $args[':region'] = $f['region'];
    }
    if ($f['diet'] !== '') {
        $where[] = 'r.diet = :diet';
        $args[':diet'] = $f['diet'];
    }
    if ($f['category'] !== '') {
        $where[] = 'r.category = :category';
        $args[':category'] = $f['category'];
    }
    if ($f['time'] !== '') {
        $where[] = '(r.prep_minutes + r.cook_minutes) <= :maxtime';
        $args[':maxtime'] = (int)$f['time'];
    }
    $sql = 'SELECT r.id, r.slug, r.title, r.region, r.category, r.diet, r.prep_minutes, r.cook_minutes, r.servings, r.accent, r.description
            FROM recipes r' . ($where ? ' WHERE ' . implode(' AND ', $where) : '') . ' ORDER BY r.title';
    $st = $pdo->prepare($sql);
    $st->execute($args);
    return $st->fetchAll();
}

function find_recipe_by_slug(PDO $pdo, string $slug): ?array
{
    $st = $pdo->prepare('SELECT * FROM recipes WHERE slug = ?');
    $st->execute([$slug]);
    $r = $st->fetch();
    return $r ? hydrate_recipe($pdo, $r) : null;
}

function find_recipe_by_id(PDO $pdo, int $id): ?array
{
    $st = $pdo->prepare('SELECT * FROM recipes WHERE id = ?');
    $st->execute([$id]);
    $r = $st->fetch();
    return $r ? hydrate_recipe($pdo, $r) : null;
}

function hydrate_recipe(PDO $pdo, array $r): array
{
    $st = $pdo->prepare('SELECT id, name, quantity, unit, note, search_term FROM ingredients WHERE recipe_id = ? ORDER BY position, id');
    $st->execute([$r['id']]);
    $r['ingredients'] = array_map(static function (array $i): array {
        $i['quantity'] = $i['quantity'] === null ? null : (float)$i['quantity'];
        $i['search'] = ($i['search_term'] ?? '') !== '' ? $i['search_term'] : $i['name'];
        return $i;
    }, $st->fetchAll());
    $st = $pdo->prepare('SELECT id, instruction, timer_seconds FROM steps WHERE recipe_id = ? ORDER BY position, id');
    $st->execute([$r['id']]);
    $r['steps'] = $st->fetchAll();
    return $r;
}

function unique_slug(PDO $pdo, string $base, ?int $exceptId): string
{
    $slug = $base;
    $n = 2;
    while (true) {
        $st = $pdo->prepare('SELECT id FROM recipes WHERE slug = ? AND id <> ?');
        $st->execute([$slug, $exceptId ?? 0]);
        if (!$st->fetch()) {
            return $slug;
        }
        $slug = substr($base, 0, 110) . '-' . $n++;
    }
}

/** Public JSON shape used by recipe/cook pages (only the fields the browser needs). */
function recipe_client_json(array $r): string
{
    $data = [
        'id'       => (int)$r['id'],
        'slug'     => $r['slug'],
        'title'    => $r['title'],
        'servings' => (int)$r['servings'],
        'ingredients' => array_map(static fn(array $i): array => [
            'id' => (int)$i['id'], 'name' => $i['name'], 'qty' => $i['quantity'],
            'unit' => $i['unit'], 'note' => $i['note'], 'search' => $i['search'],
        ], $r['ingredients']),
        'steps' => array_map(static fn(array $s): array => [
            'text' => $s['instruction'], 'timer' => $s['timer_seconds'] === null ? null : (int)$s['timer_seconds'],
        ], $r['steps']),
    ];
    // JSON_HEX_* keeps "</script>" and quotes inert inside a <script type="application/json"> block.
    return json_encode($data, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
}
