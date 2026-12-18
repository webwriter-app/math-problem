<!-- webwriter:metadata:start -->
# Maths tasks (`@webwriter/math-problem@0.3.0`)
[License: MIT](LICENSE) · Version 0.3.0 · `npm install @webwriter/math-problem`

Maths tasks for quizzes: formula answers checked for equivalence, coordinate planes and function graphs, geometry problems with editable figures, number lines, place-value charts, hundred charts, probability, statistics, generated arithmetic practice and problems with blanks and worked solutions.
<!-- webwriter:metadata:end -->

<!-- webwriter:manual:start -->
Maths tasks for worksheets, quizzes and self-tests. They work like the tasks of `@webwriter/tasks` and with its `<webwriter-quiz-results>`, `<webwriter-quiz-hint>` and `<webwriter-quiz-feedback>`, so documents with hints, feedback or a quiz load that package too; the snippets install it. The package also loads without it. In edit mode, the type switcher in a task's top row turns it into a task of any loaded type, a maths task or one of `@webwriter/tasks`, and the type switcher of `@webwriter/tasks` lists the maths tasks: hint, prompt, feedback, `label`, `points`, `hide-scoring` and `rubric` stay. Each task is a complete card that goes directly into the document. A task checks itself, unless the document has a `<webwriter-quiz-results>`, which submits and scores the tasks before it as one quiz. Each task publishes the signals `score` (0 to 1) and `complete`. Buttons and helper texts follow the `lang` of the task or document: write only the prompt and content in the learners' language. In German, a comma between digits is a decimal comma, so learners separate list items with `;`.

## Which widget to use

The insertion menu and the maths task switcher group activities under Arithmetic, Algebra, Geometry, Analysis and Stochastics. For example, choose Algebra for generated linear equations and Analysis for graph sketching.

- For missing side lengths, angles, areas and perimeters, use `<webwriter-geometry>`. Use `mode="display"` for a drawing without answer fields.
- An expression, equation, inequality, number or list, checked for equivalence, optionally with a unit: `<webwriter-formula>`.
- Points, lines, parabolas, sliders or a sketched graph in a coordinate plane: `<webwriter-coordinate-plane>`. With `mode="display"`, it is a figure of function graphs and points, not a task.
- Placing or reading numbers and drawing jumps on a number line: `<webwriter-number-line>`.
- Showing a number with counters, bundling, and written addition or subtraction with carries: `<webwriter-place-value>`.
- Marking numbers or filling in missing numbers on a hundred chart: `<webwriter-hundred-chart>`.
- For visual probability tasks, use `<webwriter-random-experiment>`. For data, charts and descriptive measures, use `<webwriter-statistics>`.
- A set of generated problems (+, −, ×, ÷, or linear equations) from a seed: `<webwriter-arithmetic>`.
- A statement with several answer blanks, hints and a worked solution, as in a WeBWorK problem, or a faded worked example: `<webwriter-math-problem>` with `<webwriter-math-blank>` and `<webwriter-math-step>`. A blank takes a formula, a number, a choice, a text, an interval or a union of intervals, a point, a vector, a list of points or vectors, or a matrix.
- A figure to work in as part of a problem, such as points to plot before answering: an interactive `<webwriter-geometry>`, `<webwriter-coordinate-plane>`, `<webwriter-number-line>`, `<webwriter-place-value>` or `<webwriter-hundred-chart>` in the statement or a step of a `<webwriter-math-problem>`. It is a part of the problem, not a task of its own: it has no top row or buttons, the problem checks it with its blanks (each blank and each part counts once; a part with the share of it that is right), and it locks when the problem is submitted. Its `points`, `label` and `grading-method` do not apply. A figure in `mode="display"` stays a figure.

## Stochastics

Choose **Random experiment** or **Statistics** in the insertion menu or task switcher. **Examples** sets up a particular exercise on the same card. The prompt, hints and feedback stay as written, so check the wording after changing an example. Use `mode="display"` for a figure. In a problem, an interactive experiment or statistics task counts as one part.

### Random experiment

Choose dice, coins, an urn, a spinner, cards or a custom set. Each trial starts with the full pool. Enter counts or weights as positive integers separated by spaces. For example, an urn with `weights="3 2"` and `labels="Red;Blue"` has three red balls and two blue balls. **Without replacement** removes a ball after each draw within the trial. Coins take two weights in heads, tails order. Face numbers start at 1. Sums and products use those numbers, and occurrences count the selected face.

Under **Event and answers**, set a condition or choose **Select outcomes** and mark the event in the grid. When learners must identify a manually defined event, describe it in the prompt. The example below asks for the probability of two reds and two conditional probabilities.

```html
<webwriter-random-experiment experiment="urn" weights="3 2" draws="2" without-replacement
  statistic="occurrences" face="1" target="2" view="tree" missing="branch-1-2 branch-2-2"
  answers="probability" simulation="off">
  <p slot="prompt">Complete the tree. How likely are two reds?</p>
</webwriter-random-experiment>
```

- Combine `mark`, `probability`, `frequency`, `count` and `expected` in `answers`. The count is the number of possible ordered sequences of face numbers. The expected value uses the selected statistic, or the two optional payoffs for a hit and a miss. For example, `payoffs="8 -2"` describes a net gain of 8 on a hit and a loss of 2 otherwise.
- Click branch probabilities or distribution values to create blanks. A branch key such as `branch-1-2` names the second draw after drawing face 1. A chart key such as `p-7` names the probability that the statistic equals 7. Only visible blanks count.
- A frequency question requires all trials and checks the actual hit count divided by trials. With no answers or blanks, completing the simulation earns full credit. A nonzero seed repeats the same run on reset. Each experiment supports 1–8 draws, up to 32 distinct faces, 400 possible ordered sequences and 10,000 trials.

### Statistics

Enter numbers separated by spaces or semicolons, generate a sample of integers, or connect **Experiment results** to a random experiment. For example, set `id="rolls"` on the experiment and `data-from="#rolls[results]"` on Statistics. Each trial supplies one value of the selected statistic. A change to the sample clears unfinished answers. Submitted answers keep the sample until retry. The trial history stays in memory.

Choose a list, frequency table, bar chart, histogram, dot plot or box plot. Click values to turn them into blanks and select additional questions under **Measures**. The keys `data-0`, `count-2`, `rel-count-2` and `bin-0` refer to the first observation, the count and relative frequency of 2, and the first histogram bin respectively. If the supplied information leaves more than one solution, give the missing context in the prompt.

Quartiles interpolate between sorted observations at zero-based rank (n − 1)p. Variance and standard deviation use the population denominator n. For the mode, enter all values with the highest frequency in any order, separated by semicolons. Histogram bins include the left endpoint and only the last bin includes the right endpoint.

Both tasks accept fractions, decimals with a point or comma, and percentages. The default absolute tolerance is 0.0005. Each field counts once. Marking outcomes counts as one field with wrong marks canceling correct marks. The author sees the calculated answers. The saved settings and data are visible in the HTML.

## Geometry

Start with a geometry example or select **Draw polygon** and click each vertex, ending on the first vertex. Choose **Select** to move a point, label a side or corner, or change its color. Select **Divider** to draw dashed construction lines. On the canvas, Page Up and Page Down cycle through objects. Arrow keys move the selection or cursor, Enter acts at the cursor and Escape cancels the current drawing step. Hold Alt for fine movement.

In **Missing lengths and angles**, choose **Show value** for a given measurement. Assign a different letter to each unknown. Each letter creates one answer field. For **Area** or **Perimeter**, draw a single closed polygon. The editor previews the correct values and recalculates them as the figure changes. Update any measurements written in the prompt or hints yourself. Learners can give the measured value or round to one decimal place.

The `figure` attribute contains a JSON array of shapes and divider lines. Each shape stores its vertices and sides in order. Points have coordinates on a 1000 × 700 canvas and lines refer to the point IDs. One grid interval spans 50 canvas units and represents `scale` length units. See [the triangle example](snippets/right-triangle.html). The drawing tools are adapted from [Geometry Cloze](https://github.com/webwriter-app/geometry-cloze) under its [MIT license](src/geometry/LICENSE). Existing `<ww-geometry-cloze>` drawings still use their original package.

## Markup

Every task has the frame of `@webwriter/tasks`, in this order: an optional `<webwriter-quiz-hint slot="hint">` (each paragraph is one hint step that learners reveal one at a time), then `<p slot="prompt">`, then the answer content, then an optional `<webwriter-quiz-feedback slot="feedback">`. Only `<webwriter-math-problem>` has answer content in the document: block content with `<webwriter-math-blank>` elements inline, then its `<webwriter-math-step>` elements, each with block content and optionally blanks of its own.

Write formulas in LaTeX (`\frac{1}{2}x^2`) or plain text (`1/2*x^2`, `sqrt(x)`, `x<=3`); lists with `;` (`2; -2`); units such as `m/s`, `km/h`, `cm²` or `J/(kg*K)`. A blank's `solution` of `type="interval"` is an interval or a union (`(-\infty, 3] \cup (5, 7)`, `(-inf, 3] U (5, 7)`, `{1, 2}`, `\mathbb{R}`, `\emptyset`), of `type="point"` a point (`(2, -3)`), of `type="vector"` a vector (`\langle 1, 0, 4\rangle` or `<1, 0, 4>`), for both also a list (`(1, 2); (3, 4)`), and of `type="matrix"` JSON rows (`[[1, 2], [0, "\\frac{1}{2}"]]`) or a LaTeX matrix (`\begin{bmatrix}1&2\\0&3\end{bmatrix}`). Write `solution` and the other answer attributes in plain text or plain JSON, in single quotes (`solution='[{"x":2,"y":3}]'`). The widgets obfuscate solutions with the format of `@webwriter/tasks` when an author opens the document; imported markup should write them obfuscated already (see Solution encoding), but a plain solution still works. Every task takes `self-assess`, where learners tick the criteria of `rubric` after submitting, and `ungraded` as its `grading-method`.

## How answers are checked

- Formulas are equivalent when they agree at random sample points of their variables (from -2 to 2, or `domain`). Equations and inequalities are equivalent when one is a positive multiple of the other (`2x=8` and `x=4`); a value answers an equation for one variable (`4` answers `x=4`). With `tolerance`, values may deviate by that amount (or percentage with `tolerance-mode="relative"`).
- Units convert: `10.8 km/h` answers `3 m/s` unless `strict-unit`.
- An interval answer is right when it is the same set of numbers: `[1, 2] \cup [2, 3]` answers `[1, 3]`, the order of the pieces does not matter, ends agree within `tolerance`, and whether each end belongs to the set has to agree. An infinite end never belongs to it.
- Points and vectors agree value by value, in order, each value as a formula (`(2, \frac12)` answers `(2, 0.5)`, `\langle 2t, 3\rangle` answers `\langle t+t, 3\rangle`). Points are written in parentheses; vectors in angle brackets (`<1, 2>` too), parentheses or square brackets. Lists of them match in any order unless `ordered`. Where the comma is a decimal comma, learners separate the values with `;` or `|`, as in `(2|3)`.
- A matrix blank shows a field for each cell of the solution; each cell is checked as a formula, the blank is right when all are, and a wrong cell is marked.
- A sketched graph is compared by the features in `features` (zeros, y-intercept, extrema, monotonicity) within `tolerance`, not point by point.
- `<webwriter-arithmetic>` makes the same problems for the same `seed`. Formula answers count only when they are the number itself, not a sum that gives it.

## Limits

- Positions that learners read or fill in (marked points, number-line marks, missing numbers of a hundred chart) are visible in the markup.
- Equivalence by sampling can be fooled by answers that differ only outside the sampled range: set `domain` for functions such as `\ln x` or `\sqrt{x}`.
- Graphs are expressions in `x`; parametric curves, implicit equations and inequalities as regions are not plotted.
- A problem has fixed numbers. A WeBWorK problem imported with the numbers of one seed keeps them: its rules for drawing new numbers are PG (Perl) code, which the widgets do not run. Custom answer checkers of WeBWorK, such as one that accepts any point on a line, have no counterpart; such problems stay text when imported.
- Intervals have numeric ends (`(a, 2a)` is not read), and matrices have at most 10 rows and 10 columns.

## Solution encoding

The `solution` attribute of `<webwriter-formula>`, `<webwriter-math-blank>`, `<webwriter-coordinate-plane>`, `<webwriter-number-line>`, `<webwriter-place-value>` and `<webwriter-hundred-chart>` is obfuscated with version 3 of the format of `@webwriter/tasks` (`src/components/encrypted-property.ts` in both packages). It keeps solutions out of plain sight in the HTML; the key is part of the value, so it is no protection against a learner who decodes it. Tools that write documents, such as importers, should write solutions this way:

1. Take the attribute's text as it would be written in plain form (`6x-4`, `2.5 m/s`, `(-\infty, 3]`, `[[1,2],[3,4]]`, `[{"x":2,"y":1}]`) and encode it as a JSON string, with its quotes: `"6x-4"`. Let `P` be its UTF-8 bytes.
2. The frame `F` is the length of `P` as a 4-byte unsigned big-endian integer, then `P`, then at least 2 random padding bytes, so many that the length of `F` is a multiple of 8. (The widgets add another 8 bytes in half of the cases, so that lengths say less.)
3. The key `K` is 16 random bytes. The state `s0`, `s1`, `s2`, `s3` is `K` read as four unsigned 32-bit big-endian integers; if all four are 0, `s0` is 1.
4. For each byte of `F`, step xorshift128 in 32-bit unsigned arithmetic: `t = s3; s = s0; s3 = s2; s2 = s1; s1 = s; t ^= t << 11; t ^= t >>> 8; s0 = t ^ s ^ (s >>> 19)`. The byte of the cipher text `C` is the byte of `F` XOR the lowest byte of `s0`.
5. The attribute's value is the base64 (standard alphabet, with `=` padding) of the byte 3, then `K`, then `C`.

Reading reverses this: base64-decode, require the first byte 3 and at least 21 bytes, apply the same keystream from the key in bytes 1 to 16 to the rest, read the length `n` from the first 4 bytes (at most the rest of the frame), and parse the `n` bytes after it as UTF-8 JSON. A value for which any step fails is read as plain text. `tests/solution-vectors.json` lists key, padding and result for several values; an encoder that writes the same bytes for them is right. Any JSON encoding of the string decodes the same, but to match the vectors byte for byte, escape only what JSON requires (`JSON.stringify`; in Go, a `json.Encoder` with `SetEscapeHTML(false)`, without its trailing newline).

For example, `6x-4` with the key `000102030405060708090a0b0c0d0e0f` and the padding `a0c5ea0f3459` is `AwABAgMEBQYHCAkKCwwNDg96oBkFgqYtZlqqDtZVdAPn`. Real values need fresh random key and padding bytes for every value.

## Development

`npm run build` builds `dist` with `@webwriter/build --shared-dependencies` and minifies it with `scripts/minify.mjs` (the esbuild of `@webwriter/build`). `@cortex-js/compute-engine` and `mathlive` are pinned to exact versions, since their APIs change between minor versions; update them together and run the tests.
<!-- webwriter:manual:end -->

<!-- webwriter:reference:start -->
## Usage
Each widget is a custom element with a script. From a CDN:

```html
<script type="module" src="https://cdn.jsdelivr.net/npm/@webwriter/math-problem/dist/widgets/webwriter-formula.js"></script>
<webwriter-formula></webwriter-formula>
```

With a bundler, run `npm install @webwriter/math-problem` and import `@webwriter/math-problem/widgets/webwriter-formula.js`.

## `WebwriterFormula` (`<webwriter-formula>`)

A formula answer: learners type an expression, an equation, a number or a list in a formula field. The answer
is right when it is equivalent to `solution`: `2(x+1)` answers `2x+2`, `2x=8` answers `x=4`, and `4` answers
`x=4`. With `unit`, learners give a unit too, and any unit that converts to it counts.

| Name (Attribute Name) | Type | Description | Default |
| :-- | :-- | :-- | :-- |
| `gradingMethod` (`grading-method`) | `"equivalent" \| "self-assess" \| "ungraded"` | `equivalent` (the default), `self-assess` or `ungraded`. | `"equivalent"` |
| `solution` | `unknown` | The correct answer in LaTeX or plain text (`2x+2`, `\frac{1}{2}`, `y=2x-1`, `x<3`, `2; -2` for a list, `3\,\mathrm{m/s}`). Obfuscated in the document; plain text is accepted and obfuscated when an author opens the document. | `""` |
| `tolerance` | `number` | Allowed deviation of a value: a number, or a percentage with `tolerance-mode="relative"`. | `0` |
| `toleranceMode` (`tolerance-mode`) | `"absolute" \| "relative"` | `absolute` (default): `tolerance` is a value; `relative`: a percentage of the solution. | `"absolute"` |
| `unit` | `string` | The unit of the solution, such as `m/s`. Learners type a unit in a field of its own unless `unit-given`. | `""` |
| `unitGiven` (`unit-given`) | `boolean` | Shows `unit` after the field; learners type only the value in that unit. | `false` |
| `strictUnit` (`strict-unit`) | `boolean` | Accepts only `unit` itself, not other units that convert to it (such as `km/h` for `m/s`). | `false` |
| `ordered` | `boolean` | List answers have to be in the order of the solution. | `false` |
| `domain` | `unknown` | Ranges of variables for the equivalence check, as JSON such as `{"x": [0.5, 5]}`; otherwise -2 to 2. | - |
| `prefix` | `string` | LaTeX shown before the field, such as `x =` or `f'(x) =`. | `""` |

**Shared attributes:** `label`, `points`, `hide-scoring`, `rubric` (see Shared attributes).

**Signals:**
- `score` (number): Share of the points reached, 0 to 1; 0 until submitted and when ungraded.
- `complete` (boolean): Whether the task was submitted.

**Properties:**
- `problem`: The problem whose statement or steps contain this widget. An interactive figure there, such as a coordinate plane to plot points in, is a part of the problem: the problem checks and scores it with its blanks, and it is not a task of its own.
- `isPart`: Whether this widget is graded as a part of a problem.
- `partFilled`: Whether learners have answered the part enough to check it.
- `defaultLabel`: The task's position when the author has left its label empty.

**Events:** `optionschange`

**Methods:**
- `checkValidity()`: Whether learners have answered enough to check. The Task Results widget asks before it grades.
- `reset()`: Clears the answer, as Try again and the Task Results widget's reset do.
- `gradePart(detailedFeedback)`: The share of the part that is right, 0 to 1, with the marks of detailed feedback.
- `lockPart(locked)`: Locks or unlocks the part's answer, as its problem is submitted or tried again.
- `revealTask()`: Shows the task to a learner who has to answer it: brings it into view and focuses it.
- `switchType(type)`: Turns this task into a task of another type, from this package or another one such as the tasks package, as the type switcher of the tasks package does: the hint, prompt and feedback, the shared settings (`label`, `points`, `hide-scoring`, `rubric`, self-assessment) and `id`, `lang` and `dir` stay. One undo step.

**Other methods:** `checkAnswer(detailedFeedback)`, `showRequiredWarning(show)`, `showScore(score, submitted)`, `resetFeedback()`

**Editing config:** `isolating: true` · `uninsertable: true` · `split: line` · `content: widget? p widget?` · `resize: inline` · `label: Formula answer`

## `WebwriterMathProblem` (`<webwriter-math-problem>`)

A problem with answer blanks, hints and a worked solution, as in WeBWorK: a statement (paragraphs, formulas,
figures) with any number of `webwriter-math-blank` elements for formulas, numbers or choices, followed by
`webwriter-math-step` elements. Steps are revealed one at a time (`steps="stepwise"`), after submitting
(`after-submit`), or are open from the start (`open`). Steps with blanks make a faded worked example.

| Name (Attribute Name) | Type | Description | Default |
| :-- | :-- | :-- | :-- |
| `gradingMethod` (`grading-method`) | `"partial" \| "pass-fail" \| "self-assess" \| "ungraded"` | `partial` (default; credit per blank), `pass-fail`, `self-assess` or `ungraded`. Without blanks, the problem is not graded. | `"partial"` |
| `steps` | `"stepwise" \| "after-submit" \| "open"` | How learners see the steps: `stepwise` (default, one at a time), `after-submit` (hints one at a time, the solution after submitting) or `open`. | `"stepwise"` |

**Shared attributes:** `label`, `points`, `hide-scoring`, `rubric` (see Shared attributes).

**Signals:**
- `score` (number): Share of the points reached, 0 to 1; 0 until submitted and when ungraded.
- `complete` (boolean): Whether the task was submitted.

**Properties:**
- `blanks`: The blanks of the statement and the steps, in document order.
- `parts`: The interactive figures of the statement and the steps, such as a coordinate plane to plot points in or a number line to mark: parts that this problem checks and scores with its blanks.
- `problem`: The problem whose statement or steps contain this widget. An interactive figure there, such as a coordinate plane to plot points in, is a part of the problem: the problem checks and scores it with its blanks, and it is not a task of its own.
- `isPart`: Whether this widget is graded as a part of a problem.
- `partFilled`: Whether learners have answered the part enough to check it.
- `defaultLabel`: The task's position when the author has left its label empty.

**Events:** `optionschange`

**Methods:**
- `checkValidity()`: Whether learners have answered enough to check. The Task Results widget asks before it grades.
- `checkAnswer(detailedFeedback)`: Checks the blanks and the parts: each blank counts once, each part with the share of it that is right.
- `reset()`: Clears the answer, as Try again and the Task Results widget's reset do.
- `addStep()`: Adds a solution step at the end, for authors.
- `addBlank()`: Adds a blank at the end of the statement, for authors.
- `gradePart(detailedFeedback)`: The share of the part that is right, 0 to 1, with the marks of detailed feedback.
- `lockPart(locked)`: Locks or unlocks the part's answer, as its problem is submitted or tried again.
- `revealTask()`: Shows the task to a learner who has to answer it: brings it into view and focuses it.
- `switchType(type)`: Turns this task into a task of another type, from this package or another one such as the tasks package, as the type switcher of the tasks package does: the hint, prompt and feedback, the shared settings (`label`, `points`, `hide-scoring`, `rubric`, self-assessment) and `id`, `lang` and `dir` stay. One undo step.

**Other methods:** `showRequiredWarning(show)`, `showScore(score, submitted)`, `resetFeedback()`

**Editing config:** `isolating: true` · `uninsertable: true` · `split: line` · `content: widget? p flow* webwriter-math-step* widget?` · `resize: inline` · `label: Problem with steps` · `excludedDescendants: webwriter-math-problem, webwriter-formula, webwriter-arithmetic, webwriter-quiz-results, webwriter-choice, webwriter-true-false, webwriter-order, webwriter-text, webwriter-gap, webwriter-numeric, webwriter-mark, webwriter-pairing, webwriter-categorize, webwriter-speech, webwriter-dictation, webwriter-image, webwriter-image-placements, webwriter-drawing`

## `WebwriterMathBlank` (`<webwriter-math-blank>`)

An answer blank in the statement or a step of a `webwriter-math-problem`: a formula (`type="formula"`, the
default), a number, a choice from a list, a short text, an interval or a union of intervals, a point, a vector
or a matrix. The problem checks it with its other blanks.

| Name (Attribute Name) | Type | Description | Default |
| :-- | :-- | :-- | :-- |
| `type` | `"formula" \| "number" \| "choice" \| "text" \| "interval" \| "point" \| "vector" \| "matrix"` | `formula` (default), `number`, `choice`, `text`, `interval`, `point`, `vector` or `matrix`. | `"formula"` |
| `solution` | `unknown` | The correct answer, obfuscated: a formula in LaTeX or plain text, a number, the text of the correct choice, the correct text (several texts as a JSON array of strings), an interval or union (`(-\infty, 3] \cup (5, 7)`), a point (`(1, 2)`), a vector (`\langle 1, 2, 3\rangle`), a list of points or vectors (`(1, 2); (3, 4)`), or a matrix as JSON rows (`[[1, 2], [3, 4]]`) or in LaTeX (`\begin{bmatrix}1&2\\3&4\end{bmatrix}`). | `""` |
| `choices` | `unknown` | The options of `type="choice"`, as a JSON array of strings in the order shown: `["even", "odd", "neither"]`. | - |
| `tolerance` | `number` | Allowed deviation of a value: a number, or a percentage with `tolerance-mode="relative"`. | `0` |
| `toleranceMode` (`tolerance-mode`) | `"absolute" \| "relative"` | `absolute` (default) or `relative` (`tolerance` in percent). | `"absolute"` |
| `unit` | `string` | The unit of the solution, such as `m/s`. Learners type a unit unless `unit-given`. | `""` |
| `unitGiven` (`unit-given`) | `boolean` | Shows `unit` after the field; learners type only the value in that unit. | `false` |
| `strictUnit` (`strict-unit`) | `boolean` | Accepts only `unit` itself, not other units that convert to it. | `false` |
| `ordered` | `boolean` | List answers, also lists of points or vectors, have to be in the order of the solution. | `false` |
| `domain` | `unknown` | Ranges of variables for the equivalence check, as JSON such as `{"x": [0.5, 5]}`. | - |
| `width` | `number \| undefined` | The width of the field in characters. | - |
| `label` | `string` | The accessible name of the field, such as `x-coordinate of the vertex`. | `""` |

**Properties:**
- `filled`: Whether learners have answered: for a matrix, every cell.
- `ready`: Whether the blank can be checked: its formula checker has loaded.

**Events:** `blank-input`, `optionschange`

**Methods:**
- `evaluate()`: Checks the answer against the solution.

**Other methods:** `clear()`

**Editing config:** `group: phrasing` · `inline: true` · `isolating: false` · `uninsertable: true` · `label: Answer blank`

## `WebwriterMathStep` (`<webwriter-math-step>`)

A step of the worked solution of a `webwriter-math-problem` (`kind="solution"`, the default), or a hint
(`kind="hint"`). The problem reveals its steps one at a time. A step with blanks is a faded worked example:
learners complete it.

| Name (Attribute Name) | Type | Description | Default |
| :-- | :-- | :-- | :-- |
| `kind` | `"solution" \| "hint"` | `solution` (default) or `hint`. | `"solution"` |

**Events:** `optionschange`

**Editing config:** `content: flow+` · `isolating: true` · `split: line` · `resize: none` · `uninsertable: true` · `label: Solution step`

## `WebwriterArithmetic` (`<webwriter-arithmetic>`)

Generated arithmetic problems, as in H5P's Arithmetic Quiz: `count` sums, differences, products or quotients of
numbers from `min` to `max` (`kind="arithmetic"`), or linear equations to solve for x (`kind="linear-equation"`).
The problems come from `seed`, so the same markup always shows the same problems.

| Name (Attribute Name) | Type | Description | Default |
| :-- | :-- | :-- | :-- |
| `kind` | `"arithmetic" \| "linear-equation"` | `arithmetic` (default) or `linear-equation`. | `"arithmetic"` |
| `operations` | `string` | The operations, space-separated: `add`, `subtract`, `multiply`, `divide`. Default `add`. | `"add"` |
| `equationType` (`equation-type`) | `"basic" \| "intermediate" \| "advanced"` | For linear equations: `basic` (default), `intermediate` or `advanced`. | `"basic"` |
| `min` | `number` | The smallest number in the problems (for division and equations: of the factors and solutions). | `1` |
| `max` | `number` | The largest number in the problems (for `divide`: of the divisor and the quotient). | `20` |
| `count` | `number` | How many problems, 1 to 50. | `10` |
| `seed` | `number \| undefined` | The seed of the problems: the same seed and settings give the same problems. | - |
| `answerInput` (`answer-input`) | `"number" \| "formula"` | `number` (default) or `formula` (a formula field, such as for `x = 5/3`). | `"number"` |
| `allowNegative` (`allow-negative`) | `boolean` | Subtraction may give negative results. | `false` |
| `fractions` | `boolean` | Linear equations may have fractions as solutions. | `false` |
| `newOnRetry` (`new-on-retry`) | `boolean` | Try again gives a new set of problems instead of the same one. | `false` |
| `gradingMethod` (`grading-method`) | `"partial" \| "pass-fail" \| "self-assess" \| "ungraded"` | `partial` (default; credit per problem), `pass-fail`, `self-assess` or `ungraded`. | `"partial"` |

**Shared attributes:** `label`, `points`, `hide-scoring`, `rubric` (see Shared attributes).

**Signals:**
- `score` (number): Share of the points reached, 0 to 1; 0 until submitted and when ungraded.
- `complete` (boolean): Whether the task was submitted.

**Properties:**
- `problem`: The problem whose statement or steps contain this widget. An interactive figure there, such as a coordinate plane to plot points in, is a part of the problem: the problem checks and scores it with its blanks, and it is not a task of its own.
- `isPart`: Whether this widget is graded as a part of a problem.
- `partFilled`: Whether learners have answered the part enough to check it.
- `defaultLabel`: The task's position when the author has left its label empty.

**Events:** `optionschange`

**Methods:**
- `newProblems()`: Sets a new seed: new problems in the document.
- `checkValidity()`: Whether learners have answered enough to check. The Task Results widget asks before it grades.
- `reset()`: Clears the answer, as Try again and the Task Results widget's reset do.
- `gradePart(detailedFeedback)`: The share of the part that is right, 0 to 1, with the marks of detailed feedback.
- `lockPart(locked)`: Locks or unlocks the part's answer, as its problem is submitted or tried again.
- `revealTask()`: Shows the task to a learner who has to answer it: brings it into view and focuses it.
- `switchType(type)`: Turns this task into a task of another type, from this package or another one such as the tasks package, as the type switcher of the tasks package does: the hint, prompt and feedback, the shared settings (`label`, `points`, `hide-scoring`, `rubric`, self-assessment) and `id`, `lang` and `dir` stay. One undo step.

**Other methods:** `checkAnswer(detailedFeedback)`, `showRequiredWarning(show)`, `showScore(score, submitted)`, `resetFeedback()`

**Editing config:** `isolating: true` · `uninsertable: true` · `split: line` · `content: widget? p widget?` · `resize: inline` · `label: Arithmetic practice`

## `WebwriterGeometry` (`<webwriter-geometry>`)

An editable geometry drawing. Learners find the lengths and angles marked with letters, or the area or
perimeter of one polygon. Answers are measured from the drawing and rounded to one decimal place.
With `mode="display"` the drawing is a figure without answers.

| Name (Attribute Name) | Type | Description | Default |
| :-- | :-- | :-- | :-- |
| `mode` | `"labels" \| "area" \| "perimeter" \| "display"` | What to find: named sides and angles (`labels`), `area`, `perimeter`, or no task (`display`). | `"labels"` |
| `figure` | `Figure` | The drawing as a JSON array of shapes and divider lines on a 1000 × 700 canvas. | `[]` |
| `scale` | `number` | Length of one grid interval (50 drawing units). | `1` |
| `hidegrid` | `boolean` | Omit the grid from the drawing. | `false` |
| `abstractrightangle` | `boolean` | Show measured right angles as squares. | `false` |
| `gradingMethod` (`grading-method`) | `"partial" \| "pass-fail" \| "self-assess" \| "ungraded"` | Partial credit per value, all or nothing, self-assessment or ungraded. | `"partial"` |

**Shared attributes:** `label`, `points`, `hide-scoring`, `rubric` (see Shared attributes).

**Signals:**
- `score` (number): Share of the points reached, 0 to 1; 0 until submitted and when ungraded.
- `complete` (boolean): Whether the task was submitted.

**Properties:**
- `problem`: The problem whose statement or steps contain this widget. An interactive figure there, such as a coordinate plane to plot points in, is a part of the problem: the problem checks and scores it with its blanks, and it is not a task of its own.
- `isPart`: Whether this widget is graded as a part of a problem.
- `partFilled`: Whether learners have answered the part enough to check it.
- `defaultLabel`: The task's position when the author has left its label empty.

**Events:** `optionschange`

**Methods:**
- `checkValidity()`: Whether learners have answered enough to check. The Task Results widget asks before it grades.
- `reset()`: Clears the answer, as Try again and the Task Results widget's reset do.
- `gradePart(detailedFeedback)`: The share of the part that is right, 0 to 1, with the marks of detailed feedback.
- `lockPart(locked)`: Locks or unlocks the part's answer, as its problem is submitted or tried again.
- `revealTask()`: Shows the task to a learner who has to answer it: brings it into view and focuses it.
- `switchType(type)`: Turns this task into a task of another type, from this package or another one such as the tasks package, as the type switcher of the tasks package does: the hint, prompt and feedback, the shared settings (`label`, `points`, `hide-scoring`, `rubric`, self-assessment) and `id`, `lang` and `dir` stay. One undo step.

**Other methods:** `checkAnswer(detailedFeedback)`, `showRequiredWarning(show)`, `showScore(score, submitted)`, `resetFeedback()`

**Editing config:** `isolating: true` · `uninsertable: true` · `split: line` · `content: widget? p? widget?` · `resize: inline` · `label: Geometry`

## `WebwriterCoordinatePlane` (`<webwriter-coordinate-plane>`)

A coordinate plane. As a task, learners plot points (`mode="plot"`), read the coordinates of marked points
(`read`), place a line (`line`) or a parabola (`parabola`) by dragging two points, set sliders until a graph
matches (`sliders`), or sketch a graph that is checked for its key features (`sketch`). With `mode="display"`
it is a figure of graphs and points, not a task.

| Name (Attribute Name) | Type | Description | Default |
| :-- | :-- | :-- | :-- |
| `mode` | `"display" \| "plot" \| "read" \| "line" \| "parabola" \| "sliders" \| "sketch"` | The activity: `plot` (default), `read`, `line`, `parabola`, `sliders`, `sketch`, or `display` for a figure. | `"plot"` |
| `gradingMethod` (`grading-method`) | `"partial" \| "pass-fail" \| "self-assess" \| "ungraded"` | `partial` (default; credit per point, coordinate, slider or feature), `pass-fail`, `self-assess` or `ungraded`. | `"partial"` |
| `xMin` (`x-min`) | `number` | The smallest x value shown. | `-5` |
| `xMax` (`x-max`) | `number` | The largest x value shown. | `5` |
| `yMin` (`y-min`) | `number` | The smallest y value shown. | `-5` |
| `yMax` (`y-max`) | `number` | The largest y value shown. | `5` |
| `xStep` (`x-step`) | `number` | The distance of grid lines and ticks on the x-axis. | `1` |
| `yStep` (`y-step`) | `number` | The distance of the grid lines and labels on the y-axis. | `1` |
| `xLabel` (`x-label`) | `string` | The label of the x-axis. | `"x"` |
| `yLabel` (`y-label`) | `string` | The label of the y-axis. | `"y"` |
| `snap` | `number` | Points that learners drag move in steps of this size; 0 moves freely. | `1` |
| `functions` | `unknown` | Graphs shown in every mode, as a JSON array of expressions in x (`["x^2", "f(x) = 2x+1"]`) or of `{"expression", "label"}`. In `sliders` mode, the first graph uses the sliders' parameters. | - |
| `marks` | `unknown` | Points shown, as JSON `[{"x": 1, "y": 2, "label": "A"}]`. In `read` mode, learners type the coordinates of the labelled ones. | - |
| `parameters` | `unknown` | The sliders of `sliders` mode, as JSON `{"a": {"min": -5, "max": 5, "step": 0.5, "value": 1}}`. | - |
| `solution` | `unknown` | The correct answer, obfuscated: in `plot` mode the points as JSON (`[{"x": 1, "y": 2}]`); in `line`, `parabola` and `sketch` the graph as an expression in x (`2x-1`, `y = (x-1)^2 - 4`, `x = 3` for a vertical line); in `sliders` the parameter values as JSON (`{"a": 2, "b": -1}`). `read` mode needs none. | `""` |
| `features` | `string` | Features that a sketch has to show, space-separated: `zeros`, `y-intercept`, `extrema`, `monotonicity`. | `"zeros y-intercept extrema"` |
| `tolerance` | `number \| undefined` | How far a point, coordinate, slider or feature may be off. Without it: half the snap or slider step, 0.5 for sketches. | - |

**Shared attributes:** `label`, `points`, `hide-scoring`, `rubric` (see Shared attributes).

**Signals:**
- `score` (number): Share of the points reached, 0 to 1; 0 until submitted and when ungraded.
- `complete` (boolean): Whether the task was submitted.

**Properties:**
- `problem`: The problem whose statement or steps contain this widget. An interactive figure there, such as a coordinate plane to plot points in, is a part of the problem: the problem checks and scores it with its blanks, and it is not a task of its own.
- `isPart`: Whether this widget is graded as a part of a problem.
- `partFilled`: Whether learners have answered the part enough to check it.
- `defaultLabel`: The task's position when the author has left its label empty.

**Events:** `optionschange`

**Methods:**
- `checkValidity()`: Whether learners have answered enough to check. The Task Results widget asks before it grades.
- `reset()`: Clears the answer, as Try again and the Task Results widget's reset do.
- `gradePart(detailedFeedback)`: The share of the part that is right, 0 to 1, with the marks of detailed feedback.
- `lockPart(locked)`: Locks or unlocks the part's answer, as its problem is submitted or tried again.
- `revealTask()`: Shows the task to a learner who has to answer it: brings it into view and focuses it.
- `switchType(type)`: Turns this task into a task of another type, from this package or another one such as the tasks package, as the type switcher of the tasks package does: the hint, prompt and feedback, the shared settings (`label`, `points`, `hide-scoring`, `rubric`, self-assessment) and `id`, `lang` and `dir` stay. One undo step.

**Other methods:** `checkAnswer(detailedFeedback)`, `showRequiredWarning(show)`, `showScore(score, submitted)`, `resetFeedback()`

**Editing config:** `isolating: true` · `uninsertable: true` · `split: line` · `content: widget? p? widget?` · `resize: inline` · `label: Coordinate plane`

## `WebwriterNumberLine` (`<webwriter-number-line>`)

A number line with any range and ticks. Learners place numbers on it (`mode="place"`), read the values of
marked points (`read`), or draw jumps from number to number (`jumps`), such as 3 + 4 + 2 as jumps from 3 to 7
to 9. With `mode="display"` it is a figure, not a task.

| Name (Attribute Name) | Type | Description | Default |
| :-- | :-- | :-- | :-- |
| `mode` | `"place" \| "read" \| "jumps" \| "display"` | `place` (default), `read`, `jumps`, or `display` for a figure. | `"place"` |
| `gradingMethod` (`grading-method`) | `"partial" \| "pass-fail" \| "self-assess" \| "ungraded"` | `partial` (default; credit per number or jump), `pass-fail`, `self-assess` or `ungraded`. | `"partial"` |
| `min` | `number` | The number at the start of the line. | `0` |
| `max` | `number` | The number at the end of the line. | `10` |
| `step` | `number` | The distance of ticks. | `1` |
| `labelStep` (`label-step`) | `number \| undefined` | The distance of labelled ticks; without it, as many as fit. | - |
| `snap` | `number \| undefined` | Learners' points move in steps of this size; without it, the tick step. 0 moves freely. | - |
| `tolerance` | `number \| undefined` | How far a number may be off; without it, half the snap step (0 in `read` mode). | - |
| `labelFormat` (`label-format`) | `"decimal" \| "fraction"` | `decimal` (default) or `fraction` labels, such as 1/4 instead of 0.25. | `"decimal"` |
| `marks` | `unknown` | Marked numbers, as JSON: numbers or `{"value", "label"}`. In `read` mode, learners type the values of the labelled ones. | - |
| `jumps` | `unknown` | Jumps shown, as JSON `[{"from": 3, "to": 7, "label": "+4"}]`. | - |
| `solution` | `unknown` | The correct answer, obfuscated: in `place` mode the numbers to place, as JSON (`[0.75]`, or `[{"value": 0.75, "label": "3/4"}]` to show learners a labelled point for each); in `jumps` mode the numbers that the jumps go through, starting point first (`[3, 7, 9]`). `read` mode needs none. | `""` |

**Shared attributes:** `label`, `points`, `hide-scoring`, `rubric` (see Shared attributes).

**Signals:**
- `score` (number): Share of the points reached, 0 to 1; 0 until submitted and when ungraded.
- `complete` (boolean): Whether the task was submitted.

**Properties:**
- `problem`: The problem whose statement or steps contain this widget. An interactive figure there, such as a coordinate plane to plot points in, is a part of the problem: the problem checks and scores it with its blanks, and it is not a task of its own.
- `isPart`: Whether this widget is graded as a part of a problem.
- `partFilled`: Whether learners have answered the part enough to check it.
- `defaultLabel`: The task's position when the author has left its label empty.

**Events:** `optionschange`

**Methods:**
- `checkValidity()`: Whether learners have answered enough to check. The Task Results widget asks before it grades.
- `reset()`: Clears the answer, as Try again and the Task Results widget's reset do.
- `gradePart(detailedFeedback)`: The share of the part that is right, 0 to 1, with the marks of detailed feedback.
- `lockPart(locked)`: Locks or unlocks the part's answer, as its problem is submitted or tried again.
- `revealTask()`: Shows the task to a learner who has to answer it: brings it into view and focuses it.
- `switchType(type)`: Turns this task into a task of another type, from this package or another one such as the tasks package, as the type switcher of the tasks package does: the hint, prompt and feedback, the shared settings (`label`, `points`, `hide-scoring`, `rubric`, self-assessment) and `id`, `lang` and `dir` stay. One undo step.

**Other methods:** `checkAnswer(detailedFeedback)`, `showRequiredWarning(show)`, `showScore(score, submitted)`, `resetFeedback()`

**Editing config:** `isolating: true` · `uninsertable: true` · `split: line` · `content: widget? p? widget?` · `resize: inline` · `label: Number line`

## `WebwriterPlaceValue` (`<webwriter-place-value>`)

A place-value chart with thousands, hundreds, tens and ones (up to millions). Learners show a number with
counters, bundling ten counters into one of the next column and unbundling one into ten (`mode="build"`), or
work out a written addition or subtraction digit by digit with its carries (`add`, `subtract`). With
`mode="display"` it shows counters as a figure.

| Name (Attribute Name) | Type | Description | Default |
| :-- | :-- | :-- | :-- |
| `mode` | `"build" \| "add" \| "subtract" \| "display"` | `build` (default), `add`, `subtract`, or `display` for a figure. | `"build"` |
| `gradingMethod` (`grading-method`) | `"partial" \| "pass-fail" \| "self-assess" \| "ungraded"` | `partial` (default; credit per digit and carry), `pass-fail`, `self-assess` or `ungraded`. In `build` mode, the number is right or wrong. | `"partial"` |
| `columns` | `number` | The number of columns, from the ones up to the millions (1 to 7, default 4: thousands to ones). Written calculations add columns as their numbers need. | `4` |
| `solution` | `unknown` | The number to show in `build` mode, obfuscated. | `""` |
| `start` | `unknown` | The counters at the start, as JSON, from the highest column to the ones: `[1, 0, 12, 3]`. | - |
| `canonical` | `boolean` | In `build` mode, the number has to be shown with at most 9 counters per column (bundled). | `false` |
| `operands` | `unknown` | The numbers of `add` and `subtract`, as JSON: `[347, 285]`; the first minus the others in `subtract`. | - |
| `checkCarries` (`check-carries`) | `boolean` | Also grades the carries (or borrows) that learners write above the result. | `false` |

**Shared attributes:** `label`, `points`, `hide-scoring`, `rubric` (see Shared attributes).

**Signals:**
- `score` (number): Share of the points reached, 0 to 1; 0 until submitted and when ungraded.
- `complete` (boolean): Whether the task was submitted.

**Properties:**
- `problem`: The problem whose statement or steps contain this widget. An interactive figure there, such as a coordinate plane to plot points in, is a part of the problem: the problem checks and scores it with its blanks, and it is not a task of its own.
- `isPart`: Whether this widget is graded as a part of a problem.
- `partFilled`: Whether learners have answered the part enough to check it.
- `defaultLabel`: The task's position when the author has left its label empty.

**Events:** `optionschange`

**Methods:**
- `checkValidity()`: Whether learners have answered enough to check. The Task Results widget asks before it grades.
- `reset()`: Clears the answer, as Try again and the Task Results widget's reset do.
- `gradePart(detailedFeedback)`: The share of the part that is right, 0 to 1, with the marks of detailed feedback.
- `lockPart(locked)`: Locks or unlocks the part's answer, as its problem is submitted or tried again.
- `revealTask()`: Shows the task to a learner who has to answer it: brings it into view and focuses it.
- `switchType(type)`: Turns this task into a task of another type, from this package or another one such as the tasks package, as the type switcher of the tasks package does: the hint, prompt and feedback, the shared settings (`label`, `points`, `hide-scoring`, `rubric`, self-assessment) and `id`, `lang` and `dir` stay. One undo step.

**Other methods:** `checkAnswer(detailedFeedback)`, `showRequiredWarning(show)`, `showScore(score, submitted)`, `resetFeedback()`

**Editing config:** `isolating: true` · `uninsertable: true` · `split: line` · `content: widget? p? widget?` · `resize: inline` · `label: Place-value chart`

## `WebwriterHundredChart` (`<webwriter-hundred-chart>`)

A hundred chart (1 to 100 in rows of ten, or any start and size). Learners mark numbers, such as all multiples
of 3 (`mode="mark"`), or fill in hidden numbers (`fill`). With `mode="display"` it is a figure with marked numbers.

| Name (Attribute Name) | Type | Description | Default |
| :-- | :-- | :-- | :-- |
| `mode` | `"mark" \| "fill" \| "display"` | `mark` (default), `fill`, or `display` for a figure. | `"mark"` |
| `gradingMethod` (`grading-method`) | `"partial" \| "pass-fail" \| "self-assess" \| "ungraded"` | `partial` (default; wrong marks cancel right ones), `pass-fail`, `self-assess` or `ungraded`. | `"partial"` |
| `start` | `number` | The first number of the chart. | `1` |
| `size` | `number` | How many numbers the chart shows (at most 400). | `100` |
| `perRow` (`per-row`) | `number` | How many numbers stand in a row. | `10` |
| `marked` | `unknown` | Numbers shown highlighted, as JSON: `[5, 10, 15]`. | - |
| `missing` | `unknown` | Numbers that learners fill in (`fill` mode), as JSON: `[23, 47, 68]`. | - |
| `solution` | `unknown` | The numbers to mark in `mark` mode, as JSON (`[3, 6, 9]`), obfuscated. | `""` |

**Shared attributes:** `label`, `points`, `hide-scoring`, `rubric` (see Shared attributes).

**Signals:**
- `score` (number): Share of the points reached, 0 to 1; 0 until submitted and when ungraded.
- `complete` (boolean): Whether the task was submitted.

**Properties:**
- `problem`: The problem whose statement or steps contain this widget. An interactive figure there, such as a coordinate plane to plot points in, is a part of the problem: the problem checks and scores it with its blanks, and it is not a task of its own.
- `isPart`: Whether this widget is graded as a part of a problem.
- `partFilled`: Whether learners have answered the part enough to check it.
- `defaultLabel`: The task's position when the author has left its label empty.

**Events:** `optionschange`

**Methods:**
- `checkValidity()`: Whether learners have answered enough to check. The Task Results widget asks before it grades.
- `reset()`: Clears the answer, as Try again and the Task Results widget's reset do.
- `gradePart(detailedFeedback)`: The share of the part that is right, 0 to 1, with the marks of detailed feedback.
- `lockPart(locked)`: Locks or unlocks the part's answer, as its problem is submitted or tried again.
- `revealTask()`: Shows the task to a learner who has to answer it: brings it into view and focuses it.
- `switchType(type)`: Turns this task into a task of another type, from this package or another one such as the tasks package, as the type switcher of the tasks package does: the hint, prompt and feedback, the shared settings (`label`, `points`, `hide-scoring`, `rubric`, self-assessment) and `id`, `lang` and `dir` stay. One undo step.

**Other methods:** `checkAnswer(detailedFeedback)`, `showRequiredWarning(show)`, `showScore(score, submitted)`, `resetFeedback()`

**Editing config:** `isolating: true` · `uninsertable: true` · `split: line` · `content: widget? p? widget?` · `resize: inline` · `label: Hundred chart`

## `WebwriterRandomExperiment` (`<webwriter-random-experiment>`)

Draw from a finite sample space. Branches, event probability and simulated results use the same weights.

| Name (Attribute Name) | Type | Description | Default |
| :-- | :-- | :-- | :-- |
| `experiment` | `"dice" \| "coins" \| "urn" \| "spinner" \| "cards" \| "custom"` | - | `"dice"` |
| `view` | `"objects" \| "grid" \| "tree" \| "chart"` | - | `"objects"` |
| `draws` | `number` | - | `2` |
| `faces` | `number` | - | `6` |
| `weights` | `string` | Positive integer counts for pools or relative weights for coins and spinners. | `""` |
| `labels` | `string` | Semicolon-separated names, in face order. | `""` |
| `withoutReplacement` (`without-replacement`) | `boolean` | - | `false` |
| `statistic` | `Statistic` | - | `"sum"` |
| `face` | `number` | Face to count, numbered from one. | `1` |
| `comparison` | `keyof typeof comparisons \| "manual"` | - | `"eq"` |
| `target` | `number` | - | `7` |
| `event` | `string` | Ordered outcomes in a manually chosen event, e.g. "1-2 2-1". | `""` |
| `answers` | `string` | Space-separated tasks: mark, probability, frequency, count and expected. | `"probability"` |
| `simulation` | `"off" \| "single" \| "batch"` | - | `"batch"` |
| `trials` | `number` | Number of trials until the run stops. | `100` |
| `payoffs` | `string` | Optional payoffs for event and complement, separated by a space. | `""` |
| `mode` | `"task" \| "display"` | A figure is excluded from quiz scoring. | `"task"` |
| `gradingMethod` (`grading-method`) | `"partial" \| "pass-fail" \| "self-assess" \| "ungraded"` | How the answer is graded. Each task declares its own methods; `self-assess` and `ungraded` exist in all. | `"partial"` |
| `tolerance` | `number` | Absolute error allowed for rounded answers. | `.0005` |
| `seed` | `number` | Seed for generated data. Experiments use a fresh seed for each run when zero. | `0` |
| `missing` | `string` | Space-separated keys of values to fill in. | `""` |

**Shared attributes:** `label`, `points`, `hide-scoring`, `rubric` (see Shared attributes).

**Signals:**
- `score` (number): Share of the points reached, 0 to 1; 0 until submitted and when ungraded.
- `complete` (boolean): Whether the task was submitted.
- `results` (series): Values recorded since the last reset.

**Properties:**
- `problem`: The problem whose statement or steps contain this widget. An interactive figure there, such as a coordinate plane to plot points in, is a part of the problem: the problem checks and scores it with its blanks, and it is not a task of its own.
- `isPart`: Whether this widget is graded as a part of a problem.
- `partFilled`: Whether learners have answered the part enough to check it.
- `defaultLabel`: The task's position when the author has left its label empty.

**Events:** `optionschange`

**Methods:**
- `checkValidity()`: Whether learners have answered enough to check. The Task Results widget asks before it grades.
- `reset()`: Clears the answer, as Try again and the Task Results widget's reset do.
- `gradePart(detailedFeedback)`: The share of the part that is right, 0 to 1, with the marks of detailed feedback.
- `lockPart(locked)`: Locks or unlocks the part's answer, as its problem is submitted or tried again.
- `revealTask()`: Shows the task to a learner who has to answer it: brings it into view and focuses it.
- `switchType(type)`: Turns this task into a task of another type, from this package or another one such as the tasks package, as the type switcher of the tasks package does: the hint, prompt and feedback, the shared settings (`label`, `points`, `hide-scoring`, `rubric`, self-assessment) and `id`, `lang` and `dir` stay. One undo step.

**Other methods:** `checkAnswer(detailedFeedback)`, `showRequiredWarning(show)`, `showScore(score, submitted)`, `resetFeedback()`

**Editing config:** `isolating: true` · `uninsertable: true` · `split: line` · `content: widget? p? widget?` · `resize: inline` · `label: Random experiment`

## `WebwriterStatistics` (`<webwriter-statistics>`)

Read a data set, complete a frequency table or chart and calculate selected descriptive measures.

| Name (Attribute Name) | Type | Description | Default |
| :-- | :-- | :-- | :-- |
| `data` | `string` | Manual numbers separated by spaces or semicolons. | `"1 2 4 3 2 5 4 2 3 4 4 2 4 5 4"` |
| `source` | `"manual" \| "generated"` | - | `"manual"` |
| `count` | `number` | - | `20` |
| `min` | `number` | - | `1` |
| `max` | `number` | - | `6` |
| `bins` | `number` | - | `5` |
| `view` | `"list" \| "table" \| "bars" \| "histogram" \| "dots" \| "box"` | - | `"table"` |
| `measures` | `string` | Measures to calculate, separated by spaces. | `"mean median"` |
| `showData` (`show-data`) | `boolean` | Also show the observations above the diagram. | `false` |
| `dataFrom` (`data-from`) | `string \| null` | - | `null` |
| `mode` | `"task" \| "display"` | A figure is excluded from quiz scoring. | `"task"` |
| `gradingMethod` (`grading-method`) | `"partial" \| "pass-fail" \| "self-assess" \| "ungraded"` | How the answer is graded. Each task declares its own methods; `self-assess` and `ungraded` exist in all. | `"partial"` |
| `tolerance` | `number` | Absolute error allowed for rounded answers. | `.0005` |
| `seed` | `number` | Seed for generated data. Experiments use a fresh seed for each run when zero. | `0` |
| `missing` | `string` | Space-separated keys of values to fill in. | `""` |

**Shared attributes:** `label`, `points`, `hide-scoring`, `rubric` (see Shared attributes).

**Signals:**
- `score` (number): Share of the points reached, 0 to 1; 0 until submitted and when ungraded.
- `complete` (boolean): Whether the task was submitted.

**Properties:**
- `problem`: The problem whose statement or steps contain this widget. An interactive figure there, such as a coordinate plane to plot points in, is a part of the problem: the problem checks and scores it with its blanks, and it is not a task of its own.
- `isPart`: Whether this widget is graded as a part of a problem.
- `partFilled`: Whether learners have answered the part enough to check it.
- `defaultLabel`: The task's position when the author has left its label empty.

**Events:** `optionschange`

**Methods:**
- `checkValidity()`: Whether learners have answered enough to check. The Task Results widget asks before it grades.
- `reset()`: Clears the answer, as Try again and the Task Results widget's reset do.
- `gradePart(detailedFeedback)`: The share of the part that is right, 0 to 1, with the marks of detailed feedback.
- `lockPart(locked)`: Locks or unlocks the part's answer, as its problem is submitted or tried again.
- `revealTask()`: Shows the task to a learner who has to answer it: brings it into view and focuses it.
- `switchType(type)`: Turns this task into a task of another type, from this package or another one such as the tasks package, as the type switcher of the tasks package does: the hint, prompt and feedback, the shared settings (`label`, `points`, `hide-scoring`, `rubric`, self-assessment) and `id`, `lang` and `dir` stay. One undo step.

**Other methods:** `checkAnswer(detailedFeedback)`, `showRequiredWarning(show)`, `showScore(score, submitted)`, `resetFeedback()`

**Editing config:** `isolating: true` · `uninsertable: true` · `split: line` · `content: widget? p? widget?` · `resize: inline` · `label: Statistics`

## Shared attributes
Shared by `<webwriter-formula>`, `<webwriter-math-problem>`, `<webwriter-arithmetic>`, `<webwriter-geometry>`, `<webwriter-coordinate-plane>`, `<webwriter-number-line>`, `<webwriter-place-value>`, `<webwriter-hundred-chart>`, `<webwriter-random-experiment>`, `<webwriter-statistics>`:

| Name (Attribute Name) | Type | Description | Default |
| :-- | :-- | :-- | :-- |
| `label` | `string` | The label of the task in its top row. Without it, the label is the task's position in its group (`#1`, `#2`, ...). | `""` |
| `points` | `number` | The maximum score for this task, a number above 0. Partial credit is a share of it. | `1` |
| `hideScoring` (`hide-scoring`) | `boolean` | Hides the points of this task in its header and result; learners still see whether the answer is correct. | `false` |
| `rubric` | `string` | Self-check criteria for `grading-method="self-assess"`, one per line. Learners tick the ones they met. | `""` |

## Examples
Markup from the package's snippets: the most complete example of each widget variant, and one from each snippet. `…` marks a data URL shortened to its media type. Copy the structure and attribute encoding, then replace the content.

<details>
<summary>Arithmetic practice: <code>&lt;webwriter-arithmetic&gt;</code></summary>

```html
<webwriter-arithmetic operations="add subtract" min="1" max="20" count="10" seed="4711">
	<p slot="prompt">Work out the results.</p>
</webwriter-arithmetic>
```

</details>

<details>
<summary>Linear equations: <code>&lt;webwriter-arithmetic&gt;</code></summary>

```html
<webwriter-arithmetic kind="linear-equation" equation-type="intermediate" min="1" max="10" count="5" seed="2024" answer-input="formula">
	<p slot="prompt">Solve each equation for x.</p>
</webwriter-arithmetic>
```

</details>

<details>
<summary>Number line: <code>&lt;webwriter-number-line mode="place"&gt;</code></summary>

```html
<webwriter-number-line mode="place" min="0" max="2" step="0.25" label-format="fraction" solution="[{&quot;value&quot;:0.75,&quot;label&quot;:&quot;3/4&quot;},{&quot;value&quot;:1.5,&quot;label&quot;:&quot;3/2&quot;}]">
	<p slot="prompt">Place 3/4 and 3/2 on the number line.</p>
</webwriter-number-line>
```

</details>

<details>
<summary>Jumps on the number line: <code>&lt;webwriter-number-line mode="jumps"&gt;</code></summary>

```html
<webwriter-number-line mode="jumps" min="0" max="20" step="1" label-step="5" solution="[8,10,15]">
	<p slot="prompt">Calculate 8 + 7 with jumps: first to the next ten, then the rest.</p>
</webwriter-number-line>
```

</details>

<details>
<summary>Place-value chart: <code>&lt;webwriter-place-value mode="build"&gt;</code></summary>

```html
<webwriter-place-value mode="build" columns="4" start="[0,1,12,3]" solution="223" canonical="">
	<p slot="prompt">Bundle the counters so that no column has more than 9. Which number do they show?</p>
</webwriter-place-value>
```

</details>

<details>
<summary>Written addition: <code>&lt;webwriter-place-value mode="add"&gt;</code></summary>

```html
<webwriter-place-value mode="add" operands="[347,285]" check-carries="">
	<p slot="prompt">Add in writing. Write the carries in the small boxes.</p>
</webwriter-place-value>
```

</details>

<details>
<summary>Hundred chart: <code>&lt;webwriter-hundred-chart mode="mark"&gt;</code></summary>

```html
<webwriter-hundred-chart mode="mark" solution="[3,6,9,12,15,18,21,24,27,30,33,36,39,42,45,48,51,54,57,60,63,66,69,72,75,78,81,84,87,90,93,96,99]">
	<p slot="prompt">Mark all multiples of 3.</p>
</webwriter-hundred-chart>
```

</details>

<details>
<summary>Answer with unit: <code>&lt;webwriter-formula&gt;</code></summary>

```html
<webwriter-formula solution="25" unit="m/s" tolerance="0.5">
	<p slot="prompt">A car drives 900 m in 36 s. What is its average speed?</p>
</webwriter-formula>
```

</details>

<details>
<summary>Formula answer: <code>&lt;webwriter-formula&gt;</code></summary>

```html
<webwriter-formula solution="2x+2" prefix="2(x+1) =">
	<webwriter-quiz-hint slot="hint">
		<p>Multiply each term in the brackets by 2.</p>
		<p>2 · x = 2x and 2 · 1 = 2.</p>
	</webwriter-quiz-hint>
	<p slot="prompt">Multiply out the brackets.</p>
	<webwriter-quiz-feedback slot="feedback">
		<p>2(x + 1) = 2x + 2.</p>
	</webwriter-quiz-feedback>
</webwriter-formula>
```

</details>

<details>
<summary>Problem with steps: <code>&lt;webwriter-math-problem&gt;</code></summary>

```html
<webwriter-math-problem steps="after-submit">
	<p slot="prompt">Solve the quadratic equation.</p>
	<p><math><msup><mi>x</mi><mn>2</mn></msup><mo>−</mo><mn>5</mn><mi>x</mi><mo>+</mo><mn>6</mn><mo>=</mo><mn>0</mn></math></p>
	<p>Factorised: (x − <webwriter-math-blank type="number" solution="2" label="first number"></webwriter-math-blank>)(x − <webwriter-math-blank type="number" solution="3" label="second number"></webwriter-math-blank>) = 0</p>
	<p>All solutions: <webwriter-math-blank solution="2; 3" label="all solutions"></webwriter-math-blank></p>
	<webwriter-math-step kind="hint">
		<p>Look for two numbers whose product is 6 and whose sum is 5.</p>
	</webwriter-math-step>
	<webwriter-math-step>
		<p>2 · 3 = 6 and 2 + 3 = 5, so x² − 5x + 6 = (x − 2)(x − 3).</p>
	</webwriter-math-step>
	<webwriter-math-step>
		<p>A product is 0 when one of its factors is 0: x − 2 = 0 or x − 3 = 0.</p>
	</webwriter-math-step>
	<webwriter-math-step>
		<p>So x = 2 or x = 3.</p>
	</webwriter-math-step>
</webwriter-math-problem>
```

</details>

<details>
<summary>Worked example to complete: <code>&lt;webwriter-math-problem&gt;</code></summary>

```html
<webwriter-math-problem steps="open">
	<p slot="prompt">Complete the worked example: solve 3x + 4 = 19.</p>
	<webwriter-math-step>
		<p>Subtract 4 on both sides: 3x = 15.</p>
	</webwriter-math-step>
	<webwriter-math-step>
		<p>Divide both sides by 3: x = <webwriter-math-blank type="number" solution="5" label="x"></webwriter-math-blank></p>
	</webwriter-math-step>
</webwriter-math-problem>
```

</details>

<details>
<summary>Problem with intervals, points, vectors and a matrix: <code>&lt;webwriter-math-problem&gt;</code></summary>

```html
<webwriter-math-problem steps="after-submit">
	<p slot="prompt">Let f(x) = x² − 4x + 1, u = ⟨1, 2, 0⟩ and v = ⟨0, −2, 4⟩.</p>
	<p>Where is f decreasing? <webwriter-math-blank type="interval" solution="(-\infty, 2]" label="interval where f decreases"></webwriter-math-blank></p>
	<p>Where is f(x) &gt; 1? <webwriter-math-blank type="interval" solution="(-\infty, 0) \cup (4, \infty)" label="set where f is above 1"></webwriter-math-blank></p>
	<p>Vertex of the graph: <webwriter-math-blank type="point" solution="(2, -3)" label="vertex"></webwriter-math-blank></p>
	<p>u + v = <webwriter-math-blank type="vector" solution="\langle 1, 0, 4\rangle" label="u plus v"></webwriter-math-blank></p>
	<p>The matrix with the columns u and v: <webwriter-math-blank type="matrix" solution="[[1, 0], [2, -2], [0, 4]]" label="matrix of u and v"></webwriter-math-blank></p>
	<webwriter-math-step kind="hint">
		<p>Complete the square: f(x) = (x − 2)² − 3.</p>
	</webwriter-math-step>
	<webwriter-math-step>
		<p>f(x) = (x − 2)² − 3 falls up to its vertex (2, −3) and rises after it, so it decreases on (−∞, 2].</p>
	</webwriter-math-step>
	<webwriter-math-step>
		<p>f(x) &gt; 1 means x² − 4x &gt; 0, that is x(x − 4) &gt; 0: x &lt; 0 or x &gt; 4.</p>
	</webwriter-math-step>
	<webwriter-math-step>
		<p>Vectors add component by component: u + v = ⟨1 + 0, 2 − 2, 0 + 4⟩ = ⟨1, 0, 4⟩. Written as columns, u and v give a matrix of three rows and two columns.</p>
	</webwriter-math-step>
</webwriter-math-problem>
```

</details>

<details>
<summary>Problem with a coordinate plane: <code>&lt;webwriter-math-problem&gt;</code></summary>

```html
<webwriter-math-problem steps="after-submit">
	<p slot="prompt">The line g passes through A(0|1) and B(2|5).</p>
	<p>Plot A and B.</p>
	<webwriter-coordinate-plane mode="plot" x-min="-1" x-max="5" y-min="-1" y-max="7" solution="[{&quot;x&quot;:0,&quot;y&quot;:1},{&quot;x&quot;:2,&quot;y&quot;:5}]"></webwriter-coordinate-plane>
	<p>Slope: m = <webwriter-math-blank type="number" solution="2" label="slope"></webwriter-math-blank>, equation: g(x) = <webwriter-math-blank solution="2x+1" label="equation of g"></webwriter-math-blank></p>
	<webwriter-math-step kind="hint">
		<p>The slope is the rise divided by the run between two points of the line.</p>
	</webwriter-math-step>
	<webwriter-math-step>
		<p>m = (5 − 1) / (2 − 0) = 2.</p>
	</webwriter-math-step>
	<webwriter-math-step>
		<p>g meets the y-axis at A, so g(x) = 2x + 1.</p>
	</webwriter-math-step>
</webwriter-math-problem>
```

</details>

<details>
<summary>Area of a polygon: <code>&lt;webwriter-geometry mode="area"&gt;</code></summary>

```html
<webwriter-geometry mode="area" figure="[{&quot;_type&quot;:&quot;element&quot;,&quot;id&quot;:1,&quot;fill&quot;:&quot;#2563eb30&quot;,&quot;children&quot;:[{&quot;_type&quot;:&quot;point&quot;,&quot;id&quot;:2,&quot;x&quot;:300,&quot;y&quot;:200},
	{&quot;_type&quot;:&quot;line&quot;,&quot;id&quot;:3,&quot;start&quot;:{&quot;_type&quot;:&quot;reference&quot;,&quot;id&quot;:2},&quot;end&quot;:{&quot;_type&quot;:&quot;reference&quot;,&quot;id&quot;:4}},
	{&quot;_type&quot;:&quot;point&quot;,&quot;id&quot;:4,&quot;x&quot;:600,&quot;y&quot;:200},
	{&quot;_type&quot;:&quot;line&quot;,&quot;id&quot;:5,&quot;start&quot;:{&quot;_type&quot;:&quot;reference&quot;,&quot;id&quot;:4},&quot;end&quot;:{&quot;_type&quot;:&quot;reference&quot;,&quot;id&quot;:6}},
	{&quot;_type&quot;:&quot;point&quot;,&quot;id&quot;:6,&quot;x&quot;:700,&quot;y&quot;:300},
	{&quot;_type&quot;:&quot;line&quot;,&quot;id&quot;:7,&quot;start&quot;:{&quot;_type&quot;:&quot;reference&quot;,&quot;id&quot;:6},&quot;end&quot;:{&quot;_type&quot;:&quot;reference&quot;,&quot;id&quot;:8}},
	{&quot;_type&quot;:&quot;point&quot;,&quot;id&quot;:8,&quot;x&quot;:600,&quot;y&quot;:500},
	{&quot;_type&quot;:&quot;line&quot;,&quot;id&quot;:9,&quot;start&quot;:{&quot;_type&quot;:&quot;reference&quot;,&quot;id&quot;:8},&quot;end&quot;:{&quot;_type&quot;:&quot;reference&quot;,&quot;id&quot;:10}},
	{&quot;_type&quot;:&quot;point&quot;,&quot;id&quot;:10,&quot;x&quot;:300,&quot;y&quot;:500},
	{&quot;_type&quot;:&quot;line&quot;,&quot;id&quot;:11,&quot;start&quot;:{&quot;_type&quot;:&quot;reference&quot;,&quot;id&quot;:10},&quot;end&quot;:{&quot;_type&quot;:&quot;reference&quot;,&quot;id&quot;:2}}],&quot;closed&quot;:true}]">
	<webwriter-quiz-hint slot="hint"><p>Split the polygon into a square and a triangle.</p></webwriter-quiz-hint>
	<p slot="prompt">Find the area of the shaded polygon. Each grid square has area 1.</p>
</webwriter-geometry>
```

</details>

<details>
<summary>Perimeter of a rectangle: <code>&lt;webwriter-geometry mode="perimeter"&gt;</code></summary>

```html
<webwriter-geometry mode="perimeter" hidegrid="" figure="[{&quot;_type&quot;:&quot;element&quot;,&quot;id&quot;:1,&quot;closed&quot;:true,&quot;fill&quot;:&quot;#2563eb12&quot;,&quot;children&quot;:[
	{&quot;_type&quot;:&quot;point&quot;,&quot;id&quot;:2,&quot;x&quot;:200,&quot;y&quot;:150},
	{&quot;_type&quot;:&quot;line&quot;,&quot;id&quot;:3,&quot;showLabel&quot;:true,&quot;start&quot;:{&quot;_type&quot;:&quot;reference&quot;,&quot;id&quot;:2},&quot;end&quot;:{&quot;_type&quot;:&quot;reference&quot;,&quot;id&quot;:4}},
	{&quot;_type&quot;:&quot;point&quot;,&quot;id&quot;:4,&quot;x&quot;:800,&quot;y&quot;:150},
	{&quot;_type&quot;:&quot;line&quot;,&quot;id&quot;:5,&quot;showLabel&quot;:true,&quot;start&quot;:{&quot;_type&quot;:&quot;reference&quot;,&quot;id&quot;:4},&quot;end&quot;:{&quot;_type&quot;:&quot;reference&quot;,&quot;id&quot;:6}},
	{&quot;_type&quot;:&quot;point&quot;,&quot;id&quot;:6,&quot;x&quot;:800,&quot;y&quot;:550},
	{&quot;_type&quot;:&quot;line&quot;,&quot;id&quot;:7,&quot;start&quot;:{&quot;_type&quot;:&quot;reference&quot;,&quot;id&quot;:6},&quot;end&quot;:{&quot;_type&quot;:&quot;reference&quot;,&quot;id&quot;:8}},
	{&quot;_type&quot;:&quot;point&quot;,&quot;id&quot;:8,&quot;x&quot;:200,&quot;y&quot;:550},
	{&quot;_type&quot;:&quot;line&quot;,&quot;id&quot;:9,&quot;start&quot;:{&quot;_type&quot;:&quot;reference&quot;,&quot;id&quot;:8},&quot;end&quot;:{&quot;_type&quot;:&quot;reference&quot;,&quot;id&quot;:2}}
]}]">
	<webwriter-quiz-hint slot="hint"><p>Opposite sides of a rectangle have the same length.</p></webwriter-quiz-hint>
	<p slot="prompt">Find the perimeter of the rectangle.</p>
</webwriter-geometry>
```

</details>

<details>
<summary>Missing side lengths: <code>&lt;webwriter-geometry&gt;</code></summary>

```html
<webwriter-geometry hidegrid="" figure="[{&quot;_type&quot;:&quot;element&quot;,&quot;id&quot;:1,&quot;children&quot;:[{&quot;_type&quot;:&quot;point&quot;,&quot;id&quot;:2,&quot;x&quot;:250,&quot;y&quot;:150},
	{&quot;_type&quot;:&quot;line&quot;,&quot;id&quot;:3,&quot;showLabel&quot;:true,&quot;start&quot;:{&quot;_type&quot;:&quot;reference&quot;,&quot;id&quot;:2},&quot;end&quot;:{&quot;_type&quot;:&quot;reference&quot;,&quot;id&quot;:4}},
	{&quot;_type&quot;:&quot;point&quot;,&quot;id&quot;:4,&quot;x&quot;:700,&quot;y&quot;:150},
	{&quot;_type&quot;:&quot;line&quot;,&quot;id&quot;:5,&quot;showLabel&quot;:true,&quot;labelColor&quot;:&quot;#2563eb&quot;,&quot;labelStyle&quot;:&quot;name&quot;,&quot;labelName&quot;:&quot;b&quot;,&quot;start&quot;:{&quot;_type&quot;:&quot;reference&quot;,&quot;id&quot;:4},&quot;end&quot;:{&quot;_type&quot;:&quot;reference&quot;,&quot;id&quot;:6}},
	{&quot;_type&quot;:&quot;point&quot;,&quot;id&quot;:6,&quot;x&quot;:700,&quot;y&quot;:250},
	{&quot;_type&quot;:&quot;line&quot;,&quot;id&quot;:7,&quot;showLabel&quot;:true,&quot;start&quot;:{&quot;_type&quot;:&quot;reference&quot;,&quot;id&quot;:6},&quot;end&quot;:{&quot;_type&quot;:&quot;reference&quot;,&quot;id&quot;:8}},
	{&quot;_type&quot;:&quot;point&quot;,&quot;id&quot;:8,&quot;x&quot;:500,&quot;y&quot;:250},
	{&quot;_type&quot;:&quot;line&quot;,&quot;id&quot;:9,&quot;showLabel&quot;:true,&quot;start&quot;:{&quot;_type&quot;:&quot;reference&quot;,&quot;id&quot;:8},&quot;end&quot;:{&quot;_type&quot;:&quot;reference&quot;,&quot;id&quot;:10}},
	{&quot;_type&quot;:&quot;point&quot;,&quot;id&quot;:10,&quot;x&quot;:500,&quot;y&quot;:400},
	{&quot;_type&quot;:&quot;line&quot;,&quot;id&quot;:11,&quot;start&quot;:{&quot;_type&quot;:&quot;reference&quot;,&quot;id&quot;:10},&quot;end&quot;:{&quot;_type&quot;:&quot;reference&quot;,&quot;id&quot;:12},&quot;showLabel&quot;:true},
	{&quot;_type&quot;:&quot;point&quot;,&quot;id&quot;:12,&quot;x&quot;:600,&quot;y&quot;:400},
	{&quot;_type&quot;:&quot;line&quot;,&quot;id&quot;:13,&quot;showLabel&quot;:true,&quot;start&quot;:{&quot;_type&quot;:&quot;reference&quot;,&quot;id&quot;:12},&quot;end&quot;:{&quot;_type&quot;:&quot;reference&quot;,&quot;id&quot;:14}},
	{&quot;_type&quot;:&quot;point&quot;,&quot;id&quot;:14,&quot;x&quot;:600,&quot;y&quot;:550},
	{&quot;_type&quot;:&quot;line&quot;,&quot;id&quot;:15,&quot;showLabel&quot;:true,&quot;labelColor&quot;:&quot;#2563eb&quot;,&quot;labelStyle&quot;:&quot;name&quot;,&quot;labelName&quot;:&quot;a&quot;,&quot;start&quot;:{&quot;_type&quot;:&quot;reference&quot;,&quot;id&quot;:14},&quot;end&quot;:{&quot;_type&quot;:&quot;reference&quot;,&quot;id&quot;:16}},
	{&quot;_type&quot;:&quot;point&quot;,&quot;id&quot;:16,&quot;x&quot;:250,&quot;y&quot;:550},
	{&quot;_type&quot;:&quot;line&quot;,&quot;id&quot;:17,&quot;showLabel&quot;:true,&quot;start&quot;:{&quot;_type&quot;:&quot;reference&quot;,&quot;id&quot;:16},&quot;end&quot;:{&quot;_type&quot;:&quot;reference&quot;,&quot;id&quot;:2}}],&quot;closed&quot;:true},
	{&quot;_type&quot;:&quot;divider-line&quot;,&quot;id&quot;:18,&quot;start&quot;:{&quot;_type&quot;:&quot;absolute&quot;,&quot;x&quot;:500,&quot;y&quot;:250},&quot;end&quot;:{&quot;_type&quot;:&quot;absolute&quot;,&quot;x&quot;:500,&quot;y&quot;:150}},
	{&quot;_type&quot;:&quot;divider-line&quot;,&quot;id&quot;:19,&quot;start&quot;:{&quot;_type&quot;:&quot;absolute&quot;,&quot;x&quot;:500,&quot;y&quot;:400},&quot;end&quot;:{&quot;_type&quot;:&quot;absolute&quot;,&quot;x&quot;:500,&quot;y&quot;:550}}]">
	<webwriter-quiz-hint slot="hint"><p>Compare the horizontal lengths, then the vertical lengths.</p></webwriter-quiz-hint>
	<p slot="prompt">Find the missing lengths a and b in the polygon. All sides are horizontal or vertical.</p>
</webwriter-geometry>
```

</details>

<details>
<summary>Right triangle: <code>&lt;webwriter-geometry&gt;</code></summary>

```html
<webwriter-geometry abstractrightangle="" hidegrid="" scale="0.4" figure="[{&quot;_type&quot;:&quot;element&quot;,&quot;id&quot;:1,&quot;children&quot;:[{&quot;_type&quot;:&quot;point&quot;,&quot;id&quot;:2,&quot;x&quot;:250,&quot;y&quot;:175},
	{&quot;_type&quot;:&quot;line&quot;,&quot;id&quot;:3,&quot;showLabel&quot;:true,&quot;start&quot;:{&quot;_type&quot;:&quot;reference&quot;,&quot;id&quot;:2},&quot;end&quot;:{&quot;_type&quot;:&quot;reference&quot;,&quot;id&quot;:4}},
	{&quot;_type&quot;:&quot;point&quot;,&quot;id&quot;:4,&quot;x&quot;:750,&quot;y&quot;:175,&quot;showLabel&quot;:true},
	{&quot;_type&quot;:&quot;line&quot;,&quot;id&quot;:5,&quot;showLabel&quot;:true,&quot;start&quot;:{&quot;_type&quot;:&quot;reference&quot;,&quot;id&quot;:4},&quot;end&quot;:{&quot;_type&quot;:&quot;reference&quot;,&quot;id&quot;:6}},
	{&quot;_type&quot;:&quot;point&quot;,&quot;id&quot;:6,&quot;x&quot;:750,&quot;y&quot;:550},
	{&quot;_type&quot;:&quot;line&quot;,&quot;id&quot;:7,&quot;showLabel&quot;:true,&quot;labelStyle&quot;:&quot;name&quot;,&quot;labelName&quot;:&quot;c&quot;,&quot;labelColor&quot;:&quot;#2563eb&quot;,&quot;start&quot;:{&quot;_type&quot;:&quot;reference&quot;,&quot;id&quot;:6},&quot;end&quot;:{&quot;_type&quot;:&quot;reference&quot;,&quot;id&quot;:2}}],&quot;closed&quot;:true,&quot;fill&quot;:&quot;#2563eb12&quot;}]">
	<webwriter-quiz-hint slot="hint"><p>Use the Pythagorean theorem.</p></webwriter-quiz-hint>
	<p slot="prompt">Find the length of the hypotenuse c of a right triangle with legs 3 and 4.</p>
</webwriter-geometry>
```

</details>

<details>
<summary>Missing angle: <code>&lt;webwriter-geometry&gt;</code></summary>

```html
<webwriter-geometry abstractrightangle="" hidegrid="" figure="[{&quot;_type&quot;:&quot;element&quot;,&quot;id&quot;:1,&quot;children&quot;:[{&quot;_type&quot;:&quot;point&quot;,&quot;id&quot;:2,&quot;x&quot;:200.0,&quot;y&quot;:125.0,&quot;showLabel&quot;:true,&quot;labelStyle&quot;:&quot;name&quot;,&quot;labelName&quot;:&quot;α&quot;,&quot;labelColor&quot;:&quot;#2563eb&quot;},
	{&quot;_type&quot;:&quot;line&quot;,&quot;id&quot;:3,&quot;start&quot;:{&quot;_type&quot;:&quot;reference&quot;,&quot;id&quot;:2},&quot;end&quot;:{&quot;_type&quot;:&quot;reference&quot;,&quot;id&quot;:4}},
	{&quot;_type&quot;:&quot;point&quot;,&quot;id&quot;:4,&quot;x&quot;:800.0,&quot;y&quot;:125.0,&quot;showLabel&quot;:true},
	{&quot;_type&quot;:&quot;line&quot;,&quot;id&quot;:5,&quot;start&quot;:{&quot;_type&quot;:&quot;reference&quot;,&quot;id&quot;:4},&quot;end&quot;:{&quot;_type&quot;:&quot;reference&quot;,&quot;id&quot;:6}},
	{&quot;_type&quot;:&quot;point&quot;,&quot;id&quot;:6,&quot;x&quot;:800.0,&quot;y&quot;:575.0,&quot;showLabel&quot;:true},
	{&quot;_type&quot;:&quot;line&quot;,&quot;id&quot;:7,&quot;start&quot;:{&quot;_type&quot;:&quot;reference&quot;,&quot;id&quot;:6},&quot;end&quot;:{&quot;_type&quot;:&quot;reference&quot;,&quot;id&quot;:2}}],&quot;closed&quot;:true,&quot;fill&quot;:&quot;#2563eb12&quot;}]">
	<webwriter-quiz-hint slot="hint"><p>The angles of a triangle add up to 180°.</p></webwriter-quiz-hint>
	<p slot="prompt">Find the missing angle α in the right triangle.</p>
</webwriter-geometry>
```

</details>

<details>
<summary>Plot points: <code>&lt;webwriter-coordinate-plane mode="plot"&gt;</code></summary>

```html
<webwriter-coordinate-plane mode="plot" x-min="-5" x-max="5" y-min="-5" y-max="5" solution="[{&quot;x&quot;:2,&quot;y&quot;:3},{&quot;x&quot;:-1,&quot;y&quot;:-4}]">
	<p slot="prompt">Plot the points A(2|3) and B(−1|−4).</p>
</webwriter-coordinate-plane>
```

</details>

<details>
<summary>Sketch a graph: <code>&lt;webwriter-coordinate-plane mode="sketch"&gt;</code></summary>

```html
<webwriter-coordinate-plane mode="sketch" x-min="-4" x-max="6" y-min="-6" y-max="6" solution="x^2-2x-3" features="zeros y-intercept extrema">
	<p slot="prompt">Sketch the graph of f(x) = x² − 2x − 3. Mark its zeros, its y-intercept and its vertex.</p>
</webwriter-coordinate-plane>
```

</details>

<details>
<summary>Function graphs (figure): <code>&lt;webwriter-coordinate-plane mode="display"&gt;</code></summary>

```html
<webwriter-coordinate-plane mode="display" x-min="-4" x-max="4" y-min="-2" y-max="6" functions="[&quot;f(x) = x^2&quot;, &quot;g(x) = 2x+1&quot;]" marks="[{&quot;x&quot;:-0.414,&quot;y&quot;:0.172,&quot;label&quot;:&quot;S₁&quot;},{&quot;x&quot;:2.414,&quot;y&quot;:5.828,&quot;label&quot;:&quot;S₂&quot;}]">
	<p slot="prompt">The graphs of f and g intersect twice.</p>
</webwriter-coordinate-plane>
```

</details>

<details>
<summary>Random experiment: <code>&lt;webwriter-random-experiment&gt;</code></summary>

```html
<webwriter-random-experiment experiment="dice" draws="2" view="grid" target="7" answers="mark probability" simulation="off">
	<p slot="prompt">How likely is this event?</p>
</webwriter-random-experiment>
```

</details>

<details>
<summary>Statistics: <code>&lt;webwriter-statistics&gt;</code></summary>

```html
<webwriter-statistics data="1 2 4 3 2 5 4 2 3 4 4 2 4 5 4" view="table" missing="count-2 rel-count-4" measures="mean median">
	<p slot="prompt">Find the missing values.</p>
</webwriter-statistics>
```

</details>

## Snippets
Examples and templates that WebWriter inserts as they are: Arithmetic practice (`@webwriter/math-problem/snippets/arithmetic.html`), Number line (`@webwriter/math-problem/snippets/number-line.html`), Jumps on the number line (`@webwriter/math-problem/snippets/number-line-jumps.html`), Place-value chart (`@webwriter/math-problem/snippets/place-value.html`), Written addition (`@webwriter/math-problem/snippets/written-addition.html`), Hundred chart (`@webwriter/math-problem/snippets/hundred-chart.html`), Answer with unit (`@webwriter/math-problem/snippets/formula-unit.html`), Formula answer (`@webwriter/math-problem/snippets/formula.html`), Linear equations (`@webwriter/math-problem/snippets/linear-equations.html`), Problem with steps (`@webwriter/math-problem/snippets/math-problem.html`), Worked example to complete (`@webwriter/math-problem/snippets/worked-example.html`), Problem with intervals, points, vectors and a matrix (`@webwriter/math-problem/snippets/sets-and-vectors.html`), Area of a polygon (`@webwriter/math-problem/snippets/geometry-cloze.html`), Perimeter of a rectangle (`@webwriter/math-problem/snippets/perimeter.html`), Missing side lengths (`@webwriter/math-problem/snippets/polygon.html`), Right triangle (`@webwriter/math-problem/snippets/right-triangle.html`), Missing angle (`@webwriter/math-problem/snippets/angle.html`), Plot points (`@webwriter/math-problem/snippets/coordinate-plane.html`), Problem with a coordinate plane (`@webwriter/math-problem/snippets/problem-with-figure.html`), Sketch a graph (`@webwriter/math-problem/snippets/function-sketch.html`), Function graphs (figure) (`@webwriter/math-problem/snippets/function-figure.html`), Random experiment (`@webwriter/math-problem/snippets/random-experiment.html`), Statistics (`@webwriter/math-problem/snippets/statistics.html`).

*Attributes configure a widget in HTML; properties, methods and events are its JavaScript API. Signals are values a widget publishes; a widget with an id publishes them as `#id[signal]`, which another widget's effect attribute reads. Editing config describes how [WebWriter](https://webwriter.app) treats the widget.*
<!-- webwriter:reference:end -->

---
*Generated with @webwriter/build@2.0.0*
