import { Injectable, NotImplementedException } from '@nestjs/common';
import { CreateUserDto } from './dto/create-user.dto';

@Injectable()
export class UsersService {
  create(_dto: CreateUserDto) {
    throw new NotImplementedException('User creation not implemented yet.');
  }

  findOne(_id: string) {
    throw new NotImplementedException('User lookup not implemented yet.');
  }
}

