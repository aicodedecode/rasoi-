#!/usr/bin/env python3
"""tools/build_seed.py must reject the classes of data error found in the 2026-12-02 audit (D1–D8).
Run: python3 tests/seed_check.test.py"""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "tools"))
import build_seed as B

passed = failed = 0
def expect(name, recipe, fragment):
    global passed, failed
    errs = B.check_data(recipe, "x")
    if any(fragment in e for e in errs) if fragment else not errs:
        passed += 1
    else:
        failed += 1
        print("FAIL:", name, errs, file=sys.stderr)

def r(**kw):
    base = {"tags": [], "ing": [(1, "tsp", "Salt", "", None)], "steps": [("Mix.", None)], "subs": []}
    base.update(kw)
    return base

expect("clean recipe passes", r(), None)
expect("D1 gluten-free + plain hing", r(tags=["gluten-free"], ing=[(1, "pinch", "Asafoetida (hing)", "", "hing")]), "hing")
expect("D1 gluten-free + GF hing is fine", r(tags=["gluten-free"], ing=[(1, "pinch", "Asafoetida (hing)", "use gluten-free hing", "hing")]), None)
expect("D2 gluten-free + bread crumbs option", r(tags=["gluten-free"], ing=[(3, "tbsp", "Cornflour", "or bread crumbs", None)]), "wheat")
expect("D2 gluten-free + dough seal", r(tags=["gluten-free"], steps=[("Seal the lid with dough or foil.", None)]), "dough")
expect("D2 makki ka atta is gluten-free", r(tags=["gluten-free"], ing=[(2, "cup", "Makki ka atta (maize flour)", "", "makki atta")]), None)
expect("D3 vegan + honey", r(tags=["vegan"], ing=[(2, "tsp", "Sugar", "or honey", None)]), "honey")
expect("D5 timer vs text", r(steps=[("Make a syrup; boil 3 minutes.", 5)]), "timer")
expect("D5 a side doubles", r(steps=[("Fry 2 minutes a side.", 4)]), None)
expect("D5 a side mismatch", r(steps=[("Fry 2 minutes a side.", 5)]), "a side")
expect("D5 two phases summed", r(steps=[("Cook soft (about 3 minutes), then simmer 5 minutes.", 8)]), None)
expect("D6 step ingredient missing", r(steps=[("Finish with coriander leaves.", None)]), "coriander")
expect("D6 measured water not listed", r(ing=[(1, "cup", "Water", "", None)], steps=[("Whisk with water.", None), ("Add ¾ cup water and boil.", None)]), "water")
expect("D6 water that adds up is fine", r(ing=[(3, "cup", "Water", "", None)], steps=[("Simmer with 2 cups water.", None), ("Add 1 more cup water.", None)]), None)
expect("D8 jain + fermented needs a note", r(tags=["jain"], steps=[("Ferment overnight.", None)]), "jain")
expect("D4 advance prep needs passive time", r(marinate="Soak overnight."), "passive")
expect("D4 advance prep with passive time", r(marinate="Soak overnight.", passive=480), None)
assert B.passive_minutes("Soak rice and dal 5–6 hours, grind, then ferment the batter 8–12 hours (overnight).") == 780
assert B.passive_minutes("Soak the chickpeas overnight") == 480
assert B.passive_minutes("Soak the mustard seeds in warm water for 20 minutes") == 20
passed += 3
print(f"{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
