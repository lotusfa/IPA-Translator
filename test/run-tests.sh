#!/bin/bash
# IPA Translator Test Runner
# Run from project root: ./test/run-tests.sh [path]

BASE_DIR="$(cd "$(dirname "$0")/.." && pwd)"
TEST_DIR="$BASE_DIR/test"
status=0

show_help() {
    echo "IPA Translator - Test Runner"
    echo ""
    echo "Usage:"
    echo "  ./test/run-tests.sh              - Run all tests"
    echo "  ./test/run-tests.sh zh           - Run all tests in test/zh/"
    echo "  ./test/run-tests.sh yue          - Run all tests in test/yue/"
    echo "  ./test/run-tests.sh file.js      - Run a specific test file"
    echo ""
    echo "Examples:"
    echo "  ./test/run-tests.sh test/zh/mandarin-basic-test.test.js"
    echo "  ./test/run-tests.sh test/yue/formatters.test.js"
}

run_test() {
    local file="$1"
    local rel_path="${file#$BASE_DIR/}"
    echo "========================================"
    echo "Running: $rel_path"
    echo "----------------------------------------"
    if ! node "$file"; then
        status=1
    fi
    echo ""
}

if [ -z "$1" ]; then
    echo "Running all tests in $TEST_DIR/"
    echo ""
    while IFS= read -r file; do
        run_test "$file"
    done < <(find "$TEST_DIR" -name "*.test.js" -type f | sort)
elif [ "$1" = "-h" ] || [ "$1" = "--help" ]; then
    show_help
elif [ -f "$BASE_DIR/$1" ]; then
    run_test "$BASE_DIR/$1"
elif [ -d "$TEST_DIR/$1" ]; then
    echo "Running tests in $TEST_DIR/$1/"
    echo ""
    while IFS= read -r file; do
        run_test "$file"
    done < <(find "$TEST_DIR/$1" -name "*.test.js" -type f | sort)
else
    echo "Error: '$1' not found"
    echo ""
    show_help
    exit 1
fi

if [ "$status" -ne 0 ]; then
    echo "Test run failed"
    exit 1
fi
