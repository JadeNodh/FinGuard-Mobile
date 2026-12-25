import { body, param, query, validationResult } from 'express-validator';

// Runs the checks, then answers 400 with a readable message if any failed
export const validate = (...checks) => [
  ...checks,
  (req, res, next) => {
    const errors = validationResult(req).array({ onlyFirstError: true });
    if (errors.length === 0) return next();
    res.status(400).json({
      error: errors.map((e) => e.msg).join('. '),
      details: errors.map((e) => ({ field: e.path, message: e.msg })),
    });
  },
];

const MAX_AMOUNT = 999_999_999_999;

export const amount = (field, label, min = 0.01) =>
  body(field)
    .isFloat({ min, max: MAX_AMOUNT })
    .withMessage(`${label} must be a number from ${min} to ${MAX_AMOUNT.toLocaleString('en-US')}`)
    .toFloat();

export const text = (field, label, max) =>
  body(field)
    .isString()
    .trim()
    .isLength({ min: 1, max })
    .withMessage(`${label} is required, up to ${max} characters`);

export const date = (field, label) =>
  body(field)
    .matches(/^\d{4}-\d{2}-\d{2}$/)
    .withMessage(`${label} must be a real date in the format YYYY-MM-DD`)
    .bail()
    .isISO8601({ strict: true })
    .withMessage(`${label} must be a real date in the format YYYY-MM-DD`);

export const id = param('id').isInt({ min: 1, max: 2147483647 }).withMessage('Not a valid id').toInt();

const monthRules = (from) => [
  from('month').isInt({ min: 1, max: 12 }).withMessage('Month must be from 1 to 12').toInt(),
  from('year').isInt({ min: 2000, max: 2100 }).withMessage('Year must be from 2000 to 2100').toInt(),
];
export const monthInQuery = monthRules(query);
export const monthInBody = monthRules(body);
