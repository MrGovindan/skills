---
name: checkme
description: Check my mental model of recent code changes
disable-model-invocation: true
---
Help me verify my understanding of the recent changes. Do not edit files.

1. Read the uncommitted diff and the code around it. If there is none,
   use the last commit.
2. If I haven't explained the change yet, ask me to. Don't summarize it first.
3. Compare my explanation with the code. Say what's right, what's wrong,
   and what important thing I missed, with file:line references.
4. Then ask one question at a time about data flow, failure cases, or
   why this approach was chosen. Wait for my answer each time.
5. Finish with a corrected 5-line summary of how it works now.

My explanation or focus area: $ARGUMENTS
