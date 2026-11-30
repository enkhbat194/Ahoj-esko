#include "whisper.h"
#include <emscripten/emscripten.h>
#include <string>
static whisper_context *ctx=nullptr;
static std::string result;
extern "C" {
EMSCRIPTEN_KEEPALIVE void ahoj_close(){if(ctx)whisper_free(ctx);ctx=nullptr;result.clear();}
EMSCRIPTEN_KEEPALIVE int ahoj_init(const char *path){ahoj_close();auto p=whisper_context_default_params();p.use_gpu=false;ctx=whisper_init_from_file_with_params(path,p);return ctx?0:1;}
EMSCRIPTEN_KEEPALIVE int ahoj_run(const float *pcm,int n){
 result.clear();if(!ctx||!pcm||n<3200||n>240000)return 2;
 auto p=whisper_full_default_params(WHISPER_SAMPLING_GREEDY);
 p.language="cs";p.translate=false;p.n_threads=2;p.no_context=true;p.no_timestamps=true;p.print_progress=false;p.print_realtime=false;p.print_timestamps=false;p.print_special=false;
 if(whisper_full(ctx,p,pcm,n)!=0)return 3;
 for(int i=0;i<whisper_full_n_segments(ctx);++i)result+=whisper_full_get_segment_text(ctx,i);
 return 0;
}
EMSCRIPTEN_KEEPALIVE const char *ahoj_text(){return result.c_str();}
}
