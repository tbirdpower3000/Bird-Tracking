# Each method on its own

From runs where several methods worked at once (bt04-all-three, bt04-motion-spots). For each look and each method: did one of its own sightings land on the target (within 1.5 degrees, or twice its size), how far off, and how many sightings of other things. Desktop simulator, not a phone.

## bt04-all-three

### All targets

| Method | Found (95% range) | Error, median deg | False per 100 looks |
|---|---|---|---|
| motion | 56.0% (54.5 to 57.6) | 0.16 | 4.1 |
| spots | 53.5% (51.9 to 55.1) | 0.14 | 0.0 |
| external | 0.8% (0.6 to 1.2) | 0.54 | 1.9 |

### Found, by target model

| Target | motion | spots | external | any of them |
|---|---|---|---|---|
| crow | 84% | 78% | 2% | 87% |
| gull | 78% | 66% | 1% | 81% |
| lancet | 26% | 9% | 0% | 27% |
| mavic | 61% | 85% | 3% | 91% |
| mini | 60% | 81% | 1% | 88% |
| pigeon | 78% | 72% | 0% | 80% |
| shahed | 65% | 58% | 0% | 66% |

### Error by target model (median degrees, when seen)

| Target | motion | spots | external |
|---|---|---|---|
| crow | 0.21 | 0.16 | 0.33 |
| gull | 0.22 | 0.16 | 0.28 |
| lancet | 0.10 | 0.10 | - |
| mavic | 0.18 | 0.14 | 0.54 |
| mini | 0.19 | 0.14 | 0.74 |
| pigeon | 0.26 | 0.18 | - |
| shahed | 0.12 | 0.14 | 1.19 |

### What each method adds

| Method | Looks where only it saw the target | Share of all looks where the target was seen |
|---|---|---|
| motion | 404 | 16.4% |
| spots | 312 | 12.7% |
| external | 20 | 0.8% |

## bt04-motion-spots

### All targets

| Method | Found (95% range) | Error, median deg | False per 100 looks |
|---|---|---|---|
| motion | 56.0% (54.5 to 57.6) | 0.16 | 4.1 |
| spots | 53.5% (51.9 to 55.1) | 0.14 | 0.0 |

### Found, by target model

| Target | motion | spots | any of them |
|---|---|---|---|
| crow | 84% | 78% | 86% |
| gull | 78% | 66% | 81% |
| lancet | 26% | 9% | 27% |
| mavic | 61% | 85% | 89% |
| mini | 60% | 81% | 87% |
| pigeon | 78% | 72% | 80% |
| shahed | 65% | 58% | 66% |

### Error by target model (median degrees, when seen)

| Target | motion | spots |
|---|---|---|
| crow | 0.21 | 0.16 |
| gull | 0.22 | 0.16 |
| lancet | 0.10 | 0.10 |
| mavic | 0.18 | 0.14 |
| mini | 0.19 | 0.14 |
| pigeon | 0.26 | 0.18 |
| shahed | 0.12 | 0.14 |

### What each method adds

| Method | Looks where only it saw the target | Share of all looks where the target was seen |
|---|---|---|
| motion | 408 | 16.7% |
| spots | 312 | 12.8% |

