<?php
// Recipe CSV import/export. Pure functions; the admin page does the file and DB work.
//
// One row per recipe. Multi-line cells:
//   ingredients: one per line   "qty | unit | name | note | search term"   (qty blank = to taste)
//   steps:       one per line   "instruction | timer minutes"              (timer optional)
//   substitutions: one tip per line.   tags: comma-separated tag keys.
declare(strict_types=1);

const CSV_COLUMNS = ['slug', 'title', 'title_hi', 'region', 'cuisine', 'category', 'diet', 'spice', 'tags',
                     'prep_minutes', 'cook_minutes', 'servings', 'accent', 'description', 'advance_prep',
                     'serving_tips', 'substitutions', 'ingredients', 'steps'];
const CSV_MAX_BYTES = 2 * 1024 * 1024;
const CSV_MAX_ROWS = 500;

/**
 * Stop spreadsheet formula injection: a cell starting with = + - @ (or tab / CR) is prefixed with '
 * so Excel/Sheets show it as text. csv_unguard() reverses this on import.
 */
function csv_guard(string $v): string
{
    return preg_match('/^[=+\-@\t\r]/', $v) ? "'" . $v : $v;
}

function csv_unguard(string $v): string
{
    return preg_match("/^'[=+\\-@\\t\\r]/", $v) ? substr($v, 1) : $v;
}

function csv_qty(?float $q): string
{
    return $q === null ? '' : rtrim(rtrim(number_format($q, 2, '.', ''), '0'), '.');
}

/** A hydrated recipe (repo shape) -> list of cell strings in CSV_COLUMNS order. */
function recipe_to_csv_row(array $r): array
{
    $pipe = static fn($s) => str_replace(["|", "\r", "\n"], ['/', ' ', ' '], (string)$s);
    $ing = array_map(static fn($i) => implode(' | ', [csv_qty($i['quantity'] === null ? null : (float)$i['quantity']), $pipe($i['unit']), $pipe($i['name']), $pipe($i['note']), $pipe($i['search_term'] ?? '')]), $r['ingredients']);
    $steps = array_map(static fn($s) => $pipe($s['instruction']) . ($s['timer_seconds'] ? ' | ' . (int)round($s['timer_seconds'] / 60) : ''), $r['steps']);
    $row = [
        'slug' => $r['slug'], 'title' => $r['title'], 'title_hi' => $r['title_hi'] ?? '', 'region' => $r['region'],
        'cuisine' => $r['cuisine'] ?? '', 'category' => $r['category'], 'diet' => $r['diet'], 'spice' => (string)(int)($r['spice'] ?? 1),
        'tags' => implode(',', parse_tags($r['tags'] ?? '')), 'prep_minutes' => (string)(int)$r['prep_minutes'],
        'cook_minutes' => (string)(int)$r['cook_minutes'], 'servings' => (string)(int)$r['servings'], 'accent' => $r['accent'],
        'description' => $r['description'], 'advance_prep' => $r['advance_prep'] ?? '', 'serving_tips' => $r['serving_tips'] ?? '',
        'substitutions' => $r['substitutions'] ?? '', 'ingredients' => implode("\n", $ing), 'steps' => implode("\n", $steps),
    ];
    return array_map(static fn($c) => csv_guard((string)$c), array_values(array_replace(array_flip(CSV_COLUMNS), $row)));
}

/** Write rows as RFC 4180 CSV (UTF-8 with BOM so Excel shows Hindi correctly). */
function csv_encode(array $rows): string
{
    $fh = fopen('php://temp', 'w+');
    fwrite($fh, "\xEF\xBB\xBF");
    fputcsv($fh, CSV_COLUMNS, ',', '"', '');
    foreach ($rows as $row) {
        fputcsv($fh, $row, ',', '"', '');
    }
    rewind($fh);
    $out = (string)stream_get_contents($fh);
    fclose($fh);
    return $out;
}

/**
 * Parse CSV text into form-shaped inputs for validate_recipe_input().
 * Returns [list of ['line' => n, 'input' => array], list of error strings].
 */
function csv_parse_recipes(string $csv): array
{
    if (strlen($csv) > CSV_MAX_BYTES) {
        return [[], ['The file is larger than 2 MB.']];
    }
    if (!mb_check_encoding($csv, 'UTF-8')) {
        return [[], ['The file is not UTF-8 text. Save it as "CSV UTF-8" and try again.']];
    }
    $csv = preg_replace('/^\xEF\xBB\xBF/', '', $csv) ?? $csv;
    $fh = fopen('php://temp', 'w+');
    fwrite($fh, $csv);
    rewind($fh);
    $header = fgetcsv($fh, null, ',', '"', '');
    if (!is_array($header)) {
        return [[], ['The file is empty.']];
    }
    $header = array_map(static fn($h) => strtolower(trim((string)$h)), $header);
    $missing = array_diff(['title', 'region', 'category', 'diet', 'description', 'ingredients', 'steps'], $header);
    if ($missing) {
        return [[], ['Missing column(s): ' . implode(', ', $missing) . '. Export a CSV first to see the format.']];
    }
    $out = [];
    $errors = [];
    $line = 1;
    while (($cells = fgetcsv($fh, null, ',', '"', '')) !== false) {
        $line++;
        if ($cells === [null] || implode('', array_map('strval', $cells)) === '') {
            continue;
        }
        if (count($out) >= CSV_MAX_ROWS) {
            $errors[] = 'Only the first ' . CSV_MAX_ROWS . ' recipes are imported at a time.';
            break;
        }
        $row = [];
        foreach ($header as $i => $h) {
            if (in_array($h, CSV_COLUMNS, true)) {
                $row[$h] = csv_unguard((string)($cells[$i] ?? ''));
            }
        }
        $in = $row;
        // Optional numeric columns: blank means 0 minutes / 4 servings (the form's defaults).
        foreach (['prep_minutes' => '0', 'cook_minutes' => '0', 'servings' => '4'] as $col => $def) {
            if (trim((string)($in[$col] ?? '')) === '') {
                $in[$col] = $def;
            }
        }
        $in['tags'] = parse_tags($row['tags'] ?? '');
        $in['accent'] = $row['accent'] ?? '#B45309';
        $in['ing'] = ['name' => [], 'quantity' => [], 'unit' => [], 'note' => [], 'search' => []];
        foreach (preg_split('/\R/u', (string)($row['ingredients'] ?? '')) ?: [] as $l) {
            if (trim($l) === '') {
                continue;
            }
            $p = array_map('trim', explode('|', $l, 5)) + ['', '', '', '', ''];
            if (count(explode('|', $l)) < 3) {      // "name" only, or "qty | name"
                $p = count(explode('|', $l)) === 2 ? [$p[0], '', $p[1], '', ''] : ['', '', $p[0], '', ''];
            }
            $in['ing']['quantity'][] = $p[0];
            $in['ing']['unit'][] = $p[1];
            $in['ing']['name'][] = $p[2];
            $in['ing']['note'][] = $p[3];
            $in['ing']['search'][] = $p[4];
        }
        $in['step'] = ['text' => [], 'timer' => []];
        foreach (preg_split('/\R/u', (string)($row['steps'] ?? '')) ?: [] as $l) {
            if (trim($l) === '') {
                continue;
            }
            if (preg_match('/^(.*)\|\s*(\d{1,3})\s*$/s', $l, $m)) {
                $in['step']['text'][] = trim($m[1]);
                $in['step']['timer'][] = $m[2];
            } else {
                $in['step']['text'][] = trim($l);
                $in['step']['timer'][] = '';
            }
        }
        $out[] = ['line' => $line, 'input' => $in];
    }
    fclose($fh);
    return [$out, $errors];
}
