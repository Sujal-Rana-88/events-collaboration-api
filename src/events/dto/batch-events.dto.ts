import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, ValidateNested } from 'class-validator';
import { CreateBatchEventDto } from './create-batch-event.dto';

export class BatchEventsDto {
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => CreateBatchEventDto)
  events!: CreateBatchEventDto[];
}
