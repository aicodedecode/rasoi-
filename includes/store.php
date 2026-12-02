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
            $cache[$file] = new self($data['recipes']);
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
