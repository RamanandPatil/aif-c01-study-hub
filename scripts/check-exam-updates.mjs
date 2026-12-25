// The MONITOR package builds this script. Until then it fails on purpose, so
// nobody can mistake it for a successful check.
console.error('The exam monitor is not built yet (package MONITOR). No check was made.');
process.exitCode = 1;
