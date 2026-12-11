function parsePagination(queryObj = {}, allowedSortColumns = ['created_at'], defaultSort = 'created_at') {
  const page = Math.max(1, Number.parseInt(queryObj.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(queryObj.limit, 10) || 10));
  const offset = (page - 1) * limit;

  const requestedSort = String(queryObj.sortBy || defaultSort);
  const sortBy = allowedSortColumns.includes(requestedSort) ? requestedSort : defaultSort;
  const sortDir = String(queryObj.sortDir || 'DESC').toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

  return { page, limit, offset, sortBy, sortDir };
}

module.exports = {
  parsePagination,
};
