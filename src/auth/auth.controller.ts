import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiBody, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { SignupDto } from './dto/signup.dto';
import { Public } from './public.decorator';

@Controller('auth')
@Public()
@ApiTags('Auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('signup')
  @ApiOperation({ summary: 'Create a user account' })
  @ApiBody({
    type: SignupDto,
    examples: {
      example: {
        summary: 'Signup',
        value: { email: 'alice@example.com', password: 'secret123', name: 'Alice' },
      },
    },
  })
  @ApiOkResponse({
    description: 'Signup successful',
    schema: {
      example: {
        message: 'Signup successful',
        user: { id: 'uuid', email: 'alice@example.com', name: 'Alice' },
      },
    },
  })
  signup(@Body() dto: SignupDto) {
    return this.authService.signup(dto);
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Login and receive a JWT bearer token' })
  @ApiBody({
    type: LoginDto,
    examples: {
      example: {
        summary: 'Login',
        value: { email: 'alice@example.com', password: 'secret123' },
      },
    },
  })
  @ApiOkResponse({
    description: 'Login successful',
    schema: {
      example: {
        message: 'Login successful',
        tokenType: 'Bearer',
        accessToken: '<jwt>',
        user: { id: 'uuid', email: 'alice@example.com', name: 'Alice' },
      },
    },
  })
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }
}
