cmake_minimum_required(VERSION 3.18)
project(ahoj_whisper LANGUAGES C CXX)
if(NOT EMSCRIPTEN)
  message(FATAL_ERROR "Run using emcmake")
endif()
set(BUILD_SHARED_LIBS OFF CACHE BOOL "" FORCE)
set(WHISPER_BUILD_TESTS OFF CACHE BOOL "" FORCE)
set(WHISPER_BUILD_EXAMPLES OFF CACHE BOOL "" FORCE)
set(WHISPER_BUILD_SERVER OFF CACHE BOOL "" FORCE)
set(GGML_OPENMP OFF CACHE BOOL "" FORCE)
set(GGML_NATIVE OFF CACHE BOOL "" FORCE)
set(GGML_CCACHE OFF CACHE BOOL "" FORCE)
add_compile_options(-pthread -msimd128)
add_subdirectory("${WHISPER_SOURCE}" whisper-build)
add_executable(ahoj-whisper bridge.cpp)
target_link_libraries(ahoj-whisper PRIVATE whisper)
set_target_properties(ahoj-whisper PROPERTIES SUFFIX ".mjs" RUNTIME_OUTPUT_DIRECTORY "${CMAKE_BINARY_DIR}/out")
target_link_options(ahoj-whisper PRIVATE -pthread -msimd128 --no-entry -lworkerfs.js
  "-sMODULARIZE=1" "-sEXPORT_ES6=1" "-sENVIRONMENT=worker" "-sALLOW_MEMORY_GROWTH=1"
  "-sINITIAL_MEMORY=67108864" "-sMAXIMUM_MEMORY=1073741824" "-sPTHREAD_POOL_SIZE=2"
  "-sSTACK_SIZE=5242880" "-sFORCE_FILESYSTEM=1" "-sEXPORTED_RUNTIME_METHODS=['FS','ccall','HEAPF32']"
  "-sEXPORTED_FUNCTIONS=['_malloc','_free','_ahoj_init','_ahoj_run','_ahoj_text','_ahoj_close']")
