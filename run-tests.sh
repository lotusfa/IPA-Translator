#!/bin/bash
# IPA Translator Test Runner
# Usage:
#   ./run-tests.sh              - Run all tests
#   ./run-tests.sh zh           - Run tests in test/zh/
#   ./run-tests.sh yue          - Run tests in test/yue/
#   ./run-tests.sh file         - Run a specific test file

TEST_DIR="test"
status=0

run_test() {
    local file="$1"
    echo "========================================"
    echo "Running: $(basename "$file")"
    echo "----------------------------------------"
    if ! node "$file"; then
        status=1
    fi
    echo ""
}

collect_tests() {
    find "$1" -name "*.test.js" -type f | sort
}

if [ -z "$1" ]; then
    echo "Running all tests in $TEST_DIR/"
    echo ""
    while IFS= read -r test_file; do
        run_test "$test_file"
    done < <(collect_tests "$TEST_DIR")
elif [ -f "$1" ]; then
    run_test "$1"
else
    if [ -d "$TEST_DIR/$1" ]; then
        echo "Running tests in $TEST_DIR/$1/"
        echo ""
        while IFS= read -r test_file; do
            run_test "$test_file"
        done < <(collect_tests "$TEST_DIR/$1")
    else
        echo "Error: Directory '$1' not found in $TEST_DIR/"
        exit 1
    fi
fi

echo "========================================"
if [ "$status" -ne 0 ]; then
    echo "Test run failed"
    echo "========================================"
    exit 1
fi
echo "Test run completed"
echo "========================================"
