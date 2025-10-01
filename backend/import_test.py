"""Simple import test runner for the backend package.
Run this with the backend virtualenv Python to surface import-time errors.
"""
import importlib
import traceback

def main():
    try:
        m = importlib.import_module('app.main')
        print('Imported app.main successfully. Public attrs:')
        attrs = [a for a in dir(m) if not a.startswith('_')]
        print(attrs)
    except Exception:
        traceback.print_exc()

if __name__ == '__main__':
    main()
