<?php
// Validation for the admin recipe form. Pure function: input array in, [clean data, errors] out.
declare(strict_types=1);

function str_field(array $in, string $key, int $max): string
{
    $v = $in[$key] ?? '';
    return is_string($v) ? mb_substr(trim($v), 0, $max) : '';
}

function list_field(array $group, string $key): array
{
    $v = $group[$key] ?? [];
    return is_array($v) ? array_values($v) : [];
}

function validate_recipe_input(array $in): array
{
    $err = [];
    $d = [
        'title'        => str_field($in, 'title', 160),
        'title_hi'     => str_field($in, 'title_hi', 160),
        'cuisine'      => str_field($in, 'cuisine', 60),
        'tags'         => parse_tags($in['tags'] ?? []),
        'substitutions'=> str_field($in, 'substitutions', 3000),
        'slug'         => str_field($in, 'slug', 120),
        'region'       => str_field($in, 'region', 20),
        'category'     => str_field($in, 'category', 20),
        'diet'         => str_field($in, 'diet', 10),
        'description'  => str_field($in, 'description', 2000),
        'advance_prep' => str_field($in, 'advance_prep', 255),
        'serving_tips' => str_field($in, 'serving_tips', 2000),
        'accent'       => valid_hex_color($in['accent'] ?? '', '#B45309'),
    ];
    // Spice is optional on older forms/CSVs: default to mild.
    $in['spice'] = ($in['spice'] ?? '') === '' ? '1' : $in['spice'];
    foreach (['prep_minutes' => [0, 1440], 'cook_minutes' => [0, 1440], 'servings' => [1, 50], 'spice' => [0, 3]] as $k => [$min, $max]) {
        $v = filter_var($in[$k] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => $min, 'max_range' => $max]]);
        if ($v === false) {
            $err[$k] = match ($k) {
                'servings' => 'Servings must be between 1 and 50.',
                'spice' => 'Spice level must be 0 (none) to 3 (hot).',
                default => 'Enter minutes between 0 and 1440.',
            };
            $v = $min;
        }
        $d[$k] = $v;
    }
    if ($d['title'] === '') {
        $err['title'] = 'Give the recipe a title.';
    }
    if (!in_array($d['region'], REGIONS, true)) {
        $err['region'] = 'Choose a region.';
    }
    if (!array_key_exists($d['category'], CATEGORIES)) {
        $err['category'] = 'Choose a course.';
    }
    if (!array_key_exists($d['diet'], DIETS)) {
        $err['diet'] = 'Choose veg or non-veg.';
    }
    if ($d['description'] === '') {
        $err['description'] = 'Add a short description.';
    }
    $d['slug'] = slugify($d['slug'] !== '' ? $d['slug'] : $d['title']);

    // Ingredients: parallel arrays; rows with a blank name are ignored.
    $ing = is_array($in['ing'] ?? null) ? $in['ing'] : [];
    $names = list_field($ing, 'name');
    $qtys = list_field($ing, 'quantity');
    $units = list_field($ing, 'unit');
    $notes = list_field($ing, 'note');
    $terms = list_field($ing, 'search');
    $d['ingredients'] = [];
    foreach ($names as $i => $name) {
        $name = is_string($name) ? mb_substr(trim($name), 0, 120) : '';
        if ($name === '') {
            continue;
        }
        $rawQ = is_string($qtys[$i] ?? null) ? trim(str_replace(',', '.', $qtys[$i])) : '';
        $q = null;
        if ($rawQ !== '') {
            if (!is_numeric($rawQ) || (float)$rawQ <= 0 || (float)$rawQ > 99999) {
                $err['ingredients'] = 'Quantities must be numbers like 2, 0.5 or 250 (leave blank for “to taste”). Check: ' . $name . '.';
            } else {
                $q = round((float)$rawQ, 2);
            }
        }
        $term = is_string($terms[$i] ?? null) ? mb_substr(trim($terms[$i]), 0, 120) : '';
        $d['ingredients'][] = [
            'name' => $name,
            'quantity' => $q,
            'unit' => is_string($units[$i] ?? null) ? mb_substr(trim($units[$i]), 0, 30) : '',
            'note' => is_string($notes[$i] ?? null) ? mb_substr(trim($notes[$i]), 0, 160) : '',
            'search_term' => $term === '' ? null : $term,
        ];
    }
    if (!$d['ingredients']) {
        $err['ingredients'] = $err['ingredients'] ?? 'Add at least one ingredient.';
    }

    $step = is_array($in['step'] ?? null) ? $in['step'] : [];
    $texts = list_field($step, 'text');
    $timers = list_field($step, 'timer');
    $d['steps'] = [];
    foreach ($texts as $i => $text) {
        $text = is_string($text) ? mb_substr(trim($text), 0, 3000) : '';
        if ($text === '') {
            continue;
        }
        $t = filter_var($timers[$i] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => 600]]);
        $d['steps'][] = ['instruction' => $text, 'timer_seconds' => $t === false ? null : $t * 60];
    }
    if (!$d['steps']) {
        $err['steps'] = 'Add at least one step.';
    }
    return [$d, $err];
}

/** Save a validated recipe (insert or update) in one transaction. Returns the recipe id. */
function save_recipe(PDO $pdo, array $d, ?int $id, bool $ownTransaction = true): int
{
    if ($ownTransaction) {
        $pdo->beginTransaction();
    }
    try {
        $d['slug'] = unique_slug($pdo, $d['slug'], $id);
        $fields = [$d['slug'], $d['title'], $d['title_hi'] === '' ? null : $d['title_hi'], $d['region'], $d['cuisine'], $d['category'], $d['diet'],
                   $d['spice'], implode(',', $d['tags']), $d['prep_minutes'], $d['cook_minutes'],
                   $d['servings'], $d['accent'], $d['description'], $d['advance_prep'] === '' ? null : $d['advance_prep'],
                   $d['serving_tips'] === '' ? null : $d['serving_tips'], $d['substitutions'] === '' ? null : $d['substitutions']];
        if ($id) {
            $st = $pdo->prepare('UPDATE recipes SET slug=?, title=?, title_hi=?, region=?, cuisine=?, category=?, diet=?, spice=?, tags=?, prep_minutes=?, cook_minutes=?, servings=?, accent=?, description=?, advance_prep=?, serving_tips=?, substitutions=? WHERE id=?');
            $st->execute([...$fields, $id]);
            $pdo->prepare('DELETE FROM ingredients WHERE recipe_id = ?')->execute([$id]);
            $pdo->prepare('DELETE FROM steps WHERE recipe_id = ?')->execute([$id]);
        } else {
            $st = $pdo->prepare('INSERT INTO recipes (slug, title, title_hi, region, cuisine, category, diet, spice, tags, prep_minutes, cook_minutes, servings, accent, description, advance_prep, serving_tips, substitutions) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
            $st->execute($fields);
            $id = (int)$pdo->lastInsertId();
        }
        $si = $pdo->prepare('INSERT INTO ingredients (recipe_id, position, name, quantity, unit, note, search_term) VALUES (?,?,?,?,?,?,?)');
        foreach ($d['ingredients'] as $p => $i) {
            $si->execute([$id, $p + 1, $i['name'], $i['quantity'], $i['unit'], $i['note'], $i['search_term']]);
        }
        $ss = $pdo->prepare('INSERT INTO steps (recipe_id, position, instruction, timer_seconds) VALUES (?,?,?,?)');
        foreach ($d['steps'] as $p => $s) {
            $ss->execute([$id, $p + 1, $s['instruction'], $s['timer_seconds']]);
        }
        if ($ownTransaction) {
            $pdo->commit();
        }
        return $id;
    } catch (Throwable $ex) {
        if ($ownTransaction) {
            $pdo->rollBack();
        }
        throw $ex;
    }
}
