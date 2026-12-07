<?php
// Read-only recipe store backed by tools/recipes.json (written by tools/build_seed.py).
// The static web app is built from it with no database: includes/repo.php accepts a RecipeStore
// wherever it accepts a PDO connection.
declare(strict_types=1);

final class RecipeStore
{
    /** @var array<int, array> recipe rows keyed by id, each with 'ingredients' and 'steps' */
    private array $byId = [];
    /** @var array<string, int> */
    private array $bySlug = [];

    public function __construct(array $recipes)
    {
        foreach ($recipes as $r) {
            $r['id'] = (int)$r['id'];
            $r += ['passive_minutes' => 0, 'updated_at' => null, 'cuisine' => '', 'tags' => ''];
            $this->byId[$r['id']] = $r;
            $this->bySlug[(string)$r['slug']] = $r['id'];
        }
    }

    public static function load(string $file): self
    {
        static $cache = [];
        if (!isset($cache[$file])) {
            $raw = is_file($file) ? (string)file_get_contents($file) : '';
            $data = json_decode($raw, true);
            if (!is_array($data) || !isset($data['recipes']) || !is_array($data['recipes'])) {
                throw new RuntimeException("Recipe data not found or invalid: $file (run python3 tools/build_seed.py)");
            }
            $cache[$file] = new self(recipes_with_hindi($data['recipes'], dirname($file) . '/recipes_hi.json'));
        }
        return $cache[$file];
    }

    /** Every recipe row (with ingredients + steps), in id order. */
    public function all(): array
    {
        $all = $this->byId;
        ksort($all);
        return array_values($all);
    }

    public function byId(int $id): ?array
    {
        return $this->byId[$id] ?? null;
    }

    public function bySlug(string $slug): ?array
    {
        return isset($this->bySlug[$slug]) ? $this->byId[$this->bySlug[$slug]] : null;
    }
}

/**
 * Attach the Hindi text of each recipe (tools/recipes_hi.json, see docs/HINDI.md): description_hi, advance_prep_hi,
 * serving_tips_hi, substitutions_hi, cuisine_hi, ingredients[i].name_hi / note_hi and steps[n].instruction_hi.
 * Matched by slug and position; a recipe without Hindi simply keeps English (tools/check_hindi.py fails the build then).
 */
function recipes_with_hindi(array $recipes, string $file): array
{
    $hi = [];
    if (is_file($file)) {
        $d = json_decode((string)file_get_contents($file), true);
        $hi = is_array($d['recipes'] ?? null) ? $d['recipes'] : [];
    }
    foreach ($recipes as &$r) {
        $h = $hi[$r['slug'] ?? ''] ?? null;
        if (!is_array($h)) {
            continue;
        }
        foreach (['description', 'advance_prep', 'serving_tips', 'substitutions', 'cuisine'] as $k) {
            $r[$k . '_hi'] = (string)($h[$k] ?? '');
        }
        foreach ($r['ingredients'] as $i => &$ing) {
            $ing['name_hi'] = (string)($h['ingredients'][$i]['name'] ?? '');
            $ing['note_hi'] = (string)($h['ingredients'][$i]['note'] ?? '');
        }
        unset($ing);
        foreach ($r['steps'] as $n => &$st) {
            $st['instruction_hi'] = (string)($h['steps'][$n] ?? '');
        }
        unset($st);
    }
    unset($r);
    return $recipes;
}
