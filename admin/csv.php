<?php
// CSV export (download) and import (upload) of recipes. Admin only; import is POST + CSRF.
declare(strict_types=1);
require __DIR__ . '/../includes/admin.php';
require __DIR__ . '/../includes/repo.php';
require __DIR__ . '/../includes/recipe_form.php';
require __DIR__ . '/../includes/csv.php';

require_admin();
$pdo = db_or_fail();

if (($_GET['export'] ?? '') === '1') {
    $rows = [];
    foreach ($pdo->query('SELECT id FROM recipes ORDER BY id') as $row) {
        $rows[] = recipe_to_csv_row(find_recipe_by_id($pdo, (int)$row['id']));
    }
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="rasoi-recipes-' . date('Y-m-d') . '.csv"');
    header('X-Content-Type-Options: nosniff');
    echo csv_encode($rows);
    exit;
}

$report = null;
$fatal = [];
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST') {
    require_post_csrf();
    $file = $_FILES['csv'] ?? null;
    $dry = !empty($_POST['dry_run']);
    $mode = ($_POST['mode'] ?? '') === 'update' ? 'update' : 'skip';
    if (!is_array($file) || ($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK || !is_uploaded_file((string)$file['tmp_name'])) {
        $fatal[] = 'Choose a CSV file to upload.';
    } elseif ((int)$file['size'] > CSV_MAX_BYTES) {
        $fatal[] = 'The file is larger than 2 MB.';
    } else {
        // Read the temp file only; it is never moved into the web root or executed.
        [$items, $fatal] = csv_parse_recipes((string)file_get_contents((string)$file['tmp_name'], false, null, 0, CSV_MAX_BYTES + 1));
        $report = ['created' => [], 'updated' => [], 'skipped' => [], 'errors' => []];
        if (!$fatal) {
            $pdo->beginTransaction();
            try {
                foreach ($items as $it) {
                    [$data, $errors] = validate_recipe_input($it['input']);
                    if ($errors) {
                        $report['errors'][] = 'Row ' . $it['line'] . ' (' . ($data['title'] ?: 'untitled') . '): ' . implode(' ', $errors);
                        continue;
                    }
                    $st = $pdo->prepare('SELECT id FROM recipes WHERE slug = ?');
                    $st->execute([$data['slug']]);
                    $existing = $st->fetchColumn();
                    if ($existing && $mode === 'skip') {
                        $report['skipped'][] = $data['title'];
                        continue;
                    }
                    save_recipe($pdo, $data, $existing ? (int)$existing : null, false);
                    $report[$existing ? 'updated' : 'created'][] = $data['title'];
                }
                if ($dry || $report['errors']) {
                    $pdo->rollBack();       // all-or-nothing: fix the errors and upload again
                    $report['rolled_back'] = true;
                } else {
                    $pdo->commit();
                }
            } catch (Throwable $ex) {
                $pdo->rollBack();
                error_log('[rasoi csv] ' . $ex->getMessage());
                $fatal[] = 'The import stopped on a database error. Nothing was changed.';
            }
        }
        $report['dry'] = $dry;
    }
}

render_header('CSV import / export', ['admin' => true, 'active' => 'csv', 'noindex' => true, 'body' => 'admin-body', 'scripts' => ['admin.js']]);
?>
<main id="main" class="wrap admin">
  <div class="intro-row"><div><h1>CSV import / export</h1><p class="lede">Edit recipes in a spreadsheet and bring them back in.</p></div></div>

  <?php foreach ($fatal as $f): ?><p class="alert-line" role="alert"><?= e($f) ?></p><?php endforeach; ?>
  <?php if ($report && !$fatal): ?>
    <div class="<?= $report['errors'] ? 'alert-line' : 'ok-line' ?>" role="status" data-csv-report>
      <strong><?= $report['dry'] ? 'Dry run, nothing saved: ' : (!empty($report['rolled_back']) ? 'Nothing saved, fix these rows first: ' : 'Import finished: ') ?></strong>
      <?= count($report['created']) ?> new, <?= count($report['updated']) ?> updated, <?= count($report['skipped']) ?> skipped (already there), <?= count($report['errors']) ?> with errors.
      <?php if ($report['errors']): ?><ul><?php foreach (array_slice($report['errors'], 0, 50) as $er): ?><li><?= e($er) ?></li><?php endforeach; ?></ul><?php endif; ?>
    </div>
  <?php endif; ?>

  <div class="dash-grid">
    <section class="panel">
      <h2>Export</h2>
      <p>Download every recipe as a UTF-8 CSV (opens in Excel, Google Sheets or LibreOffice; Hindi names included).</p>
      <a class="btn btn-ink" href="<?= e(url('admin/csv.php', ['export' => '1'])) ?>"><?= icon('download') ?>Download CSV</a>
      <h3>Format</h3>
      <ul class="hint">
        <li>One row per recipe. Columns: <code><?= e(implode(', ', CSV_COLUMNS)) ?></code>.</li>
        <li><code>ingredients</code>: one per line, <code>qty | unit | name | note | search term</code>. Leave qty empty for “to taste”.</li>
        <li><code>steps</code>: one per line, <code>instruction | timer minutes</code> (timer optional).</li>
        <li><code>tags</code>: comma-separated from <code><?= e(implode(', ', array_keys(TAGS))) ?></code>. <code>spice</code>: 0–3.</li>
        <li>Recipes are matched by <code>slug</code> (made from the title when blank).</li>
      </ul>
    </section>
    <section class="panel">
      <h2>Import</h2>
      <form method="post" action="<?= e(url('admin/csv.php')) ?>" enctype="multipart/form-data" class="stack">
        <?= csrf_field() ?>
        <div class="field"><label for="csv">CSV file (max 2 MB, 500 recipes)</label><input class="form-control" type="file" id="csv" name="csv" accept=".csv,text/csv" required></div>
        <fieldset class="radios"><legend>When a recipe with the same slug exists</legend>
          <label class="radio"><input class="form-check-input" type="radio" name="mode" value="skip" checked> Skip it</label>
          <label class="radio"><input class="form-check-input" type="radio" name="mode" value="update"> Replace it with the CSV row</label>
        </fieldset>
        <label class="check"><input class="form-check-input" type="checkbox" name="dry_run" value="1" checked> Dry run first (check the file, save nothing)</label>
        <button class="btn btn-chilli" type="submit"><?= icon('upload') ?>Upload</button>
        <p class="hint">Every row is validated like the recipe form. If any row has an error, nothing is saved.</p>
      </form>
    </section>
  </div>
</main>
<?php render_footer();
