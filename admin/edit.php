<?php
declare(strict_types=1);
require __DIR__ . '/../includes/admin.php';
require __DIR__ . '/../includes/repo.php';
require __DIR__ . '/../includes/recipe_form.php';

require_admin();
$pdo = db_or_fail();

$id = filter_var($_GET['id'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]) ?: null;
$errors = [];
$blank = ['title' => '', 'title_hi' => '', 'cuisine' => '', 'spice' => 1, 'tags' => [], 'substitutions' => '', 'slug' => '', 'region' => '', 'category' => '', 'diet' => 'veg', 'prep_minutes' => 10,
          'cook_minutes' => 20, 'servings' => 4, 'accent' => '#B45309', 'description' => '', 'advance_prep' => '',
          'serving_tips' => '', 'ingredients' => [], 'steps' => []];

if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST') {
    require_post_csrf();
    [$data, $errors] = validate_recipe_input($_POST);
    if ($id && !find_recipe_by_id($pdo, $id)) {
        fail_page(404, 'Recipe not found', 'It may have been deleted.');
    }
    if (!$errors) {
        save_recipe($pdo, $data, $id);
        flash(($id ? 'Saved changes to “' : 'Added “') . $data['title'] . '”.');
        header('Location: ' . url('admin/index.php'), true, 303);
        exit;
    }
    $r = $data;
} elseif ($id) {
    $r = find_recipe_by_id($pdo, $id);
    if (!$r) {
        fail_page(404, 'Recipe not found', 'It may have been deleted.');
    }
    $r['ingredients'] = array_map(static fn($i) => $i + ['search_term' => $i['search_term'] ?? null], $r['ingredients']);
    $r['steps'] = array_map(static fn($s) => ['instruction' => $s['instruction'], 'timer_seconds' => $s['timer_seconds']], $r['steps']);
} else {
    $r = $blank;
}
foreach ($blank as $k => $v) {
    $r[$k] = $r[$k] ?? $v;
}
$r['tags'] = parse_tags($r['tags']);
// Always offer a few empty rows to type into.
$ingRows = array_merge($r['ingredients'], array_fill(0, 3, ['name' => '', 'quantity' => null, 'unit' => '', 'note' => '', 'search_term' => null]));
$stepRows = array_merge($r['steps'], array_fill(0, 2, ['instruction' => '', 'timer_seconds' => null]));

function err_for(array $errors, string $k): string
{
    return isset($errors[$k]) ? '<p class="field-error" id="err-' . e($k) . '">' . e($errors[$k]) . '</p>' : '';
}
function invalid(array $errors, string $k): string
{
    return isset($errors[$k]) ? ' aria-invalid="true" aria-describedby="err-' . e($k) . '"' : '';
}

$title = $id ? 'Edit ' . $r['title'] : 'New recipe';
render_header($title, ['admin' => true, 'active' => 'recipes', 'noindex' => true, 'body' => 'admin-body', 'scripts' => ['admin.js']]);
?>
<main id="main" class="wrap admin">
  <p class="crumb"><a href="<?= e(url('admin/index.php')) ?>"><?= icon('left') ?>All recipes</a></p>
  <h1><?= e($title) ?></h1>
  <?php if ($errors): ?>
    <div class="alert-line" role="alert"><strong>Please fix <?= count($errors) === 1 ? 'this' : 'these' ?> before saving:</strong>
      <ul><?php foreach ($errors as $m): ?><li><?= e($m) ?></li><?php endforeach; ?></ul></div>
  <?php endif; ?>

  <form method="post" action="<?= e(url('admin/edit.php', $id ? ['id' => $id] : [])) ?>" class="edit-form" novalidate>
    <?= csrf_field() ?>
    <fieldset class="panel">
      <legend>Basics</legend>
      <div class="grid-2">
        <div class="field span-2"><label for="title">Title</label><input class="form-control" id="title" name="title" value="<?= e($r['title']) ?>" maxlength="160" required<?= invalid($errors, 'title') ?>><?= err_for($errors, 'title') ?></div>
        <div class="field"><label for="title_hi">Hindi name <span class="opt">(optional, Devanagari)</span></label><input class="form-control" id="title_hi" name="title_hi" lang="hi" value="<?= e($r['title_hi']) ?>" maxlength="160"></div>
        <div class="field"><label for="cuisine">Cuisine <span class="opt">(e.g. Bengali, Kerala)</span></label><input class="form-control" id="cuisine" name="cuisine" value="<?= e($r['cuisine']) ?>" maxlength="60"></div>
        <div class="field"><label for="slug">URL name <span class="opt">(optional)</span></label><input class="form-control" id="slug" name="slug" value="<?= e($r['slug']) ?>" maxlength="120" pattern="[a-z0-9-]*" aria-describedby="slug-hint"><p class="hint" id="slug-hint">Made from the title if left blank.</p></div>
        <div class="field"><label for="accent">Plate colour</label><input class="form-control form-control-color" type="color" id="accent" name="accent" value="<?= e($r['accent']) ?>"></div>
        <div class="field"><label for="region">Region</label><select class="form-select" id="region" name="region"<?= invalid($errors, 'region') ?>><option value="">Choose…</option><?php foreach (REGIONS as $g): ?><option<?= $g === $r['region'] ? ' selected' : '' ?>><?= e($g) ?></option><?php endforeach; ?></select><?= err_for($errors, 'region') ?></div>
        <div class="field"><label for="category">Course</label><select class="form-select" id="category" name="category"<?= invalid($errors, 'category') ?>><option value="">Choose…</option><?php foreach (CATEGORIES as $k => $v): ?><option value="<?= e($k) ?>"<?= $k === $r['category'] ? ' selected' : '' ?>><?= e($v) ?></option><?php endforeach; ?></select><?= err_for($errors, 'category') ?></div>
        <fieldset class="field span-2 radios"<?= invalid($errors, 'diet') ?>><legend>Diet</legend>
          <?php foreach (DIETS as $k => $v): ?><label class="radio"><input class="form-check-input" type="radio" name="diet" value="<?= e($k) ?>"<?= $k === $r['diet'] ? ' checked' : '' ?>> <?= diet_mark($k) ?> <?= e($v) ?></label><?php endforeach; ?>
          <?= err_for($errors, 'diet') ?>
        </fieldset>
        <div class="field"><label for="spice">Spice level</label><select class="form-select" id="spice" name="spice"<?= invalid($errors, 'spice') ?>><?php foreach (SPICE_LEVELS as $k => $v): ?><option value="<?= $k ?>"<?= (int)$r['spice'] === $k ? ' selected' : '' ?>><?= $k ?> · <?= e($v) ?></option><?php endforeach; ?></select><?= err_for($errors, 'spice') ?></div>
        <fieldset class="field span-2 tag-checks"><legend>Diet &amp; festival tags</legend>
          <?php foreach (TAGS as $k => $v): ?><label class="check"><input class="form-check-input" type="checkbox" name="tags[]" value="<?= e($k) ?>"<?= in_array($k, $r['tags'], true) ? ' checked' : '' ?>> <?= e($v) ?></label><?php endforeach; ?>
        </fieldset>
        <div class="field"><label for="prep_minutes">Prep (minutes)</label><input class="form-control" type="number" inputmode="numeric" min="0" max="1440" id="prep_minutes" name="prep_minutes" value="<?= (int)$r['prep_minutes'] ?>"<?= invalid($errors, 'prep_minutes') ?>><?= err_for($errors, 'prep_minutes') ?></div>
        <div class="field"><label for="cook_minutes">Cook (minutes)</label><input class="form-control" type="number" inputmode="numeric" min="0" max="1440" id="cook_minutes" name="cook_minutes" value="<?= (int)$r['cook_minutes'] ?>"<?= invalid($errors, 'cook_minutes') ?>><?= err_for($errors, 'cook_minutes') ?></div>
        <div class="field"><label for="servings">Serves</label><input class="form-control" type="number" inputmode="numeric" min="1" max="50" id="servings" name="servings" value="<?= (int)$r['servings'] ?>"<?= invalid($errors, 'servings') ?>><?= err_for($errors, 'servings') ?></div>
        <div class="field span-2"><label for="description">Description</label><textarea class="form-control" id="description" name="description" rows="3" maxlength="2000"<?= invalid($errors, 'description') ?>><?= e($r['description']) ?></textarea><?= err_for($errors, 'description') ?></div>
        <div class="field span-2"><label for="advance_prep">Plan ahead <span class="opt">(optional — soaking, marinating, fermenting)</span></label><input class="form-control" id="advance_prep" name="advance_prep" value="<?= e($r['advance_prep']) ?>" maxlength="255"></div>
        <div class="field span-2"><label for="serving_tips">Plating &amp; serving tips</label><textarea class="form-control" id="serving_tips" name="serving_tips" rows="2" maxlength="2000"><?= e($r['serving_tips']) ?></textarea></div>
        <div class="field span-2"><label for="substitutions">Swaps &amp; tips <span class="opt">(one per line)</span></label><textarea class="form-control" id="substitutions" name="substitutions" rows="3" maxlength="3000"><?= e($r['substitutions']) ?></textarea></div>
      </div>
    </fieldset>

    <fieldset class="panel">
      <legend>Ingredients</legend>
      <p class="hint">Quantity is for the “Serves” number above. Leave it blank for “to taste”. The search term is what the grocery links look for (defaults to the name).</p>
      <?= err_for($errors, 'ingredients') ?>
      <div class="rows" data-rows="ing">
        <div class="row-head ing-row" aria-hidden="true"><span>Name</span><span>Qty</span><span>Unit</span><span>Note</span><span>Search term</span><span></span></div>
        <?php foreach ($ingRows as $n => $i): $ph = $i['name'] === ''; // example placeholders only in blank rows ?>
          <div class="ing-row" data-row>
            <label class="visually-hidden" for="in-<?= $n ?>">Ingredient name</label><input class="form-control" id="in-<?= $n ?>" name="ing[name][]" value="<?= e($i['name']) ?>" maxlength="120" <?= $ph ? 'placeholder="Name"' : '' ?>>
            <label class="visually-hidden" for="iq-<?= $n ?>">Quantity</label><input class="form-control" id="iq-<?= $n ?>" name="ing[quantity][]" value="<?= e($i['quantity'] === null ? '' : rtrim(rtrim(number_format((float)$i['quantity'], 2, '.', ''), '0'), '.')) ?>" inputmode="decimal" <?= $ph ? 'placeholder="Qty"' : '' ?>>
            <label class="visually-hidden" for="iu-<?= $n ?>">Unit</label><input class="form-control" id="iu-<?= $n ?>" name="ing[unit][]" value="<?= e($i['unit']) ?>" maxlength="30" <?= $ph ? 'placeholder="g, cup, tsp"' : '' ?> list="units">
            <label class="visually-hidden" for="io-<?= $n ?>">Note</label><input class="form-control" id="io-<?= $n ?>" name="ing[note][]" value="<?= e($i['note']) ?>" maxlength="160" <?= $ph ? 'placeholder="chopped, soaked…"' : '' ?>>
            <label class="visually-hidden" for="is-<?= $n ?>">Grocery search term</label><input class="form-control" id="is-<?= $n ?>" name="ing[search][]" value="<?= e($i['search_term'] ?? '') ?>" maxlength="120" <?= $ph ? 'placeholder="Search term"' : '' ?>>
            <button type="button" class="icon-btn icon-btn-sm" data-remove-row aria-label="Remove this ingredient"><?= icon('close') ?></button>
          </div>
        <?php endforeach; ?>
      </div>
      <datalist id="units"><option value="g"><option value="kg"><option value="ml"><option value="l"><option value="cup"><option value="tbsp"><option value="tsp"><option value="pinch"><option value="sprig"><option value="cloves"><option value="inch"><option value="bunch"></datalist>
      <button type="button" class="btn btn-outline-ink btn-sm" data-add-row="ing"><?= icon('plus') ?>Add ingredient</button>
    </fieldset>

    <fieldset class="panel">
      <legend>Steps</legend>
      <p class="hint">One action per step. Add a timer (minutes) where something needs watching — it appears in cook mode.</p>
      <?= err_for($errors, 'steps') ?>
      <ol class="rows step-rows" data-rows="step">
        <?php foreach ($stepRows as $n => $s): $ph = $s['instruction'] === ''; ?>
          <li class="step-row" data-row>
            <label class="visually-hidden" for="st-<?= $n ?>">Step instruction</label>
            <textarea class="form-control" id="st-<?= $n ?>" name="step[text][]" rows="2" maxlength="3000" <?= $ph ? 'placeholder="What to do"' : '' ?>><?= e($s['instruction']) ?></textarea>
            <div class="step-timer-field"><label for="sm-<?= $n ?>">Timer</label><input class="form-control" id="sm-<?= $n ?>" name="step[timer][]" type="number" min="1" max="600" inputmode="numeric" value="<?= $s['timer_seconds'] ? (int)round($s['timer_seconds'] / 60) : '' ?>" <?= $ph ? 'placeholder="min"' : '' ?>></div>
            <button type="button" class="icon-btn icon-btn-sm" data-remove-row aria-label="Remove this step"><?= icon('close') ?></button>
          </li>
        <?php endforeach; ?>
      </ol>
      <button type="button" class="btn btn-outline-ink btn-sm" data-add-row="step"><?= icon('plus') ?>Add step</button>
    </fieldset>

    <div class="form-bar">
      <button class="btn btn-chilli btn-lg" type="submit"><?= $id ? 'Save changes' : 'Add recipe' ?></button>
      <a class="btn btn-quiet" href="<?= e(url('admin/index.php')) ?>">Cancel</a>
    </div>
  </form>
</main>
<?php render_footer();
