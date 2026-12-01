#!/bin/bash
set -e
cd /mnt/c/Users/袁文翎/Documents/expense-agent-bench
export PA_LLM_API_KEY=2003426817264898139
node run_agent.mjs 3 glm-t3 2>&1
