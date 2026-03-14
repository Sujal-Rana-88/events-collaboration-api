import {
  ValidationArguments,
  ValidatorConstraint,
  ValidatorConstraintInterface,
  registerDecorator,
} from 'class-validator';

@ValidatorConstraint({ name: 'isStartBeforeEnd', async: false })
export class IsStartBeforeEndConstraint implements ValidatorConstraintInterface {
  validate(value: unknown, args: ValidationArguments): boolean {
    if (typeof value !== 'string') return false;
    const object = args.object as { startTime?: unknown };
    if (typeof object.startTime !== 'string') return false;

    const start = new Date(object.startTime);
    const end = new Date(value);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return false;
    return start.getTime() < end.getTime();
  }

  defaultMessage(): string {
    return 'endTime must be after startTime';
  }
}

export function IsEndTimeAfterStartTime() {
  return function (object: object, propertyName: string) {
    registerDecorator({
      target: object.constructor,
      propertyName,
      options: { message: 'endTime must be after startTime' },
      validator: IsStartBeforeEndConstraint,
    });
  };
}

