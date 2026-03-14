import {
  IsArray,
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';
import { EventStatus } from '../event-status.enum';
import { IsEndTimeAfterStartTime } from '../validators/start-before-end.validator';

export class CreateBatchEventDto {
  @IsString()
  @IsNotEmpty()
  title!: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsEnum(EventStatus)
  status!: EventStatus;

  @IsDateString()
  startTime!: string;

  @IsDateString()
  @IsEndTimeAfterStartTime()
  endTime!: string;

  @IsArray()
  @IsUUID('4', { each: true })
  @IsOptional()
  inviteeIds?: string[];
}
