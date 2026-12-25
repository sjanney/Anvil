# Lessons

## Set up

Copy [scripts/lesson.py](../scripts/lesson.py) to `anvil-lessons/lesson.py` in the project, and tell the user that you did. It needs only Python 3. It trains a tiny network to tell two groups of points apart. The points are made up. The validation points are the same in every run and have no mistakes.

Get the interpreter from `compute_status`. Start each run with `run_launch`, or `anvil run launch -`:

```json
{
  "version": 1,
  "name": "Lesson: learning rate 0.3",
  "command": "python3",
  "args": ["anvil-lessons/lesson.py", "--learning-rate", "0.3"],
  "seed": 1,
  "limits": { "maxMinutes": 5 }
}
```

- Put the setting that changes in the name, so the user can find the run.
- Pass `none` as the experiment, so a lesson does not use the budget of a real one.
- Compare runs with `runs_compare`, and tell the user to open them in **Compare** in Anvil.
- The script accepts `--learning-rate` (0.3), `--steps` (2000), `--examples` (400), `--mistakes` (0, the share of wrong answers in the training data) and `--width` (16, the size of the network).
- It logs `loss`, `validation_loss` and `validation_accuracy`. At the end it also gives `best_validation_loss` and `best_step`.

The results below are means over seeds 1 to 20. A single run differs, so use the numbers of the run that you made. **Lower loss is better.**

## First run

Run the default settings with seed 1.

- **Ask before:** "The model starts with random numbers. How often is it right at step 0, and how often at the end?"
- **Expect:** about 95% correct at the end, and a validation loss near 0.13. Most of the gain comes in the first few hundred steps.
- **Idea:** a step looks at a few examples, measures the error (the loss), and moves each number of the model a little to make it smaller. Validation points show if it works on data that it has not seen.
- **Check:** "Why not only look at the training loss?"

`anvil run starter` is another first run: a tiny text model.

## Learning rate

| `--learning-rate` | Validation loss | What the user sees |
| --- | --- | --- |
| 0.003 | 0.33 | Falls slowly, and still falls at the end |
| 0.3 | 0.13 | Falls fast, then levels off |
| 30 | 10 (4 to 24) | Jumps far above the start |

Seen with all 20 seeds. Start with 0.3. Then let the user choose a much smaller and a much larger value, and predict both.

For 30, set `"stopOnDivergence": false` in `limits`. If not, Anvil can stop the run because the loss grows, which is the correct thing to do in real work. Say so.

- **Hint:** "Think of walking down into a valley in fog. How long are your steps?"
- **Idea:** the learning rate is the size of each step. Too small wastes time. Too large jumps over the valley.
- **Check:** "The curve still falls at the last step. What are two things you could change?"

## Overfitting

`--examples 40 --mistakes 0.2 --width 64 --steps 6000`

A large network, few examples, and one in five answers is wrong.

- **Expect:** the training loss falls to about 0.06. The validation loss is lowest early, between step 150 and 900 (about 0.35), and then rises to about 1.2. Seen with all 20 seeds.
- **Ask after:** "Which line would you trust, and at which step would you stop?"
- **Hint:** "The model has seen 40 examples thousands of times. What could it do instead of learning the rule?"
- **Idea:** the model memorizes the examples, with their mistakes. That is overfitting. Keep the best checkpoint, not the last one.
- **Then:** ask for one change that could help, and try it. `--examples 400` gives a validation loss of about 0.30 at the end, with all 20 seeds below the first setting.
- **Check:** "Your training loss is almost zero. Is that good news?"

## Better or more data

| Settings | Validation loss | Correct |
| --- | --- | --- |
| `--examples 60 --mistakes 0.3` | 0.69 | 69% |
| `--examples 120 --mistakes 0.3` | 0.50 | 77% |
| `--examples 600 --mistakes 0.3` | 0.43 | 89% |
| `--examples 60` | 0.24 | 93% |

Run the first one. Then ask: "You have time for one thing: collect ten times more examples of the same quality, or correct the 60 that you have. Which one?" Run the user's choice first, then the other.

- **Expect:** corrected examples win over ten times more examples, with 19 of 20 seeds. More data still helps.
- **Do not overclaim:** here, 30% of the answers are wrong, and the task is simple. With clean data, more examples is often the better choice.
- **Check:** "How could you find out how many mistakes your own data has?"

## Seeds

Compare `--examples 60 --width 16` with `--examples 60 --width 32`.

1. Run both with seed 1. Ask: "Which network is better? How sure are you?"
2. Ask what the user expects from other seeds. Then run seeds 2, 3 and 4 of both.

- **Expect:** the means are close, 0.24 and 0.26. One setting goes from 0.13 to 0.96 between seeds, so the seed matters far more than the size of the network.
- **Idea:** the seed chooses the random start, the order of the examples, and here also the examples. A small difference between two single runs says almost nothing.
- **Then:** show what Anvil does with this. In an experiment, one seed is never enough to call a setup `better`. Read the `verdict` and its reason in `experiment_get`, and do not decide yourself.
- **Check:** "A blog post says that a setting improved the loss from 0.24 to 0.23. What do you ask first?"

## First fine-tune

This one needs a real model, so it can need a large download. Ask first. Use a small model that is already on the machine if there is one, and follow the smoke run in `anvil-train-model`. Let the user write five test questions and predict how the answers change. Then compare the answers of the base model and the checkpoint.
