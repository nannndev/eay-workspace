import { configure } from '@testing-library/dom';

// findBy*/waitFor default to 1s, which heavy jsdom suites miss when every worker runs in parallel.
configure({ asyncUtilTimeout: 5000 });
