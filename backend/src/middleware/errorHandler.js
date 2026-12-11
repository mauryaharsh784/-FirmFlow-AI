function errorHandler(err, req, res, _next) {
  const status = err.statusCode || 500;
  if (status >= 500) {
    console.error(`[FirmFlow API Error] ${req.method} ${req.originalUrl}:`, err.message);
  }
  res.status(status).json({
    success: false,
    message: status >= 500 ? 'Internal server error' : err.message,
  });
}

module.exports = {
  errorHandler,
};
